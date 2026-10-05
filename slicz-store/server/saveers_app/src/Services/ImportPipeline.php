<?php
declare(strict_types=1);

namespace Saveers\Services;

use PDO;
use RuntimeException;
use Saveers\Config;

/**
 * Server-side merchant import pipeline.
 *
 * Mirrors every Checkpoint #2 protection so the browser is never trusted:
 *   - forbidden columns (photo/image/logo/review/menu/promo/coupon/price/email)
 *     are blocked before any row is read
 *   - image and logo URLs in any cell reject the row
 *   - only permitted business facts are normalised and stored
 *   - duplicates are HELD for review, never merged
 *   - a dry run writes NOTHING
 *   - a commit writes ONLY an import batch and its staging records
 *   - approval creates an UNCLAIMED merchant listing and never a coupon,
 *     deal, price, voucher or expiration
 *   - every stored image is a Saveers generic category placeholder
 */
final class ImportPipeline
{
    /** Cells beginning with these characters are neutralised (CSV formula injection). */
    private const FORMULA_PREFIX = ['=', '+', '-', '@', "\t", "\r"];

    public static function maxUploadBytes(): int
    {
        return max(1024, Config::int('IMPORT_MAX_UPLOAD_BYTES', 2_097_152));
    }

    /** Reject anything that is not a plain CSV upload of an acceptable size. */
    public static function assertAcceptableUpload(array $file): void
    {
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            throw new RuntimeException('The file could not be uploaded.');
        }
        if (($file['size'] ?? 0) <= 0 || $file['size'] > self::maxUploadBytes()) {
            throw new RuntimeException('The file is empty or larger than the permitted size.');
        }
        $name = (string) ($file['name'] ?? '');
        if (preg_match('/\.csv$/i', $name) !== 1) {
            throw new RuntimeException('Only .csv directory exports are accepted.');
        }
        $bytes = (string) file_get_contents($file['tmp_name'], false, null, 0, 4096);
        if ($bytes !== '' && preg_match('/[\x00-\x08\x0E-\x1F]/', $bytes) === 1) {
            throw new RuntimeException('The file does not appear to be plain CSV text.');
        }
    }

    public static function sanitizeFilename(string $name): string
    {
        $base = basename($name);
        return substr(preg_replace('/[^A-Za-z0-9._-]/', '_', $base) ?? 'upload.csv', 0, 255);
    }

    /** Neutralise spreadsheet formula injection without altering business meaning. */
    public static function safeCell(string $value): string
    {
        $v = trim(str_replace(["\0", "\r\n"], ['', "\n"], $value));
        if ($v !== '' && in_array($v[0], self::FORMULA_PREFIX, true)) {
            $v = "'" . $v;
        }
        return mb_substr($v, 0, 500);
    }

    /** @return string[][] */
    public static function parseCsv(string $text): array
    {
        $text = preg_replace('/^\xEF\xBB\xBF/', '', $text) ?? $text;
        $rows = [];
        $fh = fopen('php://temp', 'r+');
        if ($fh === false) {
            throw new RuntimeException('The file could not be read.');
        }
        fwrite($fh, $text);
        rewind($fh);
        while (($row = fgetcsv($fh, 0, ',', '"', '')) !== false) {
            if ($row === [null] || $row === false) {
                continue;
            }
            $clean = array_map(static fn($c) => self::safeCell((string) ($c ?? '')), $row);
            if (implode('', $clean) === '') {
                continue;
            }
            $rows[] = $clean;
        }
        fclose($fh);
        if (count($rows) < 2) {
            throw new RuntimeException('The file must contain a header row and at least one record.');
        }
        return $rows;
    }

    /**
     * Header inspection for the preview screen. No rows are processed here.
     * @return array<string,mixed>
     */
    public static function preview(array $rows, int $sampleSize = 5): array
    {
        $headers = $rows[0];
        $forbidden = MerchantImportService::forbiddenColumns($headers);
        return [
            'headers'            => $headers,
            'forbidden_columns'  => $forbidden,
            'suggested_mapping'  => self::suggestMapping($headers),
            'total_rows'         => count($rows) - 1,
            'sample'             => array_slice($rows, 1, $sampleSize),
            'allowed_fields'     => MerchantImportService::ALLOWED_FIELDS,
            'required_fields'    => MerchantImportService::REQUIRED_FIELDS,
        ];
    }

    /** @return array<string,string> header => allowed field ('' when unmapped) */
    public static function suggestMapping(array $headers): array
    {
        $patterns = [
            'business_name'    => '/^(business|company|merchant|name|dba)/i',
            'category'         => '/categ|type|cuisine|industry/i',
            'street_address'   => '/street|address(?!.*2)|addr/i',
            'city'             => '/city|town|locality/i',
            'state'            => '/state|province|region/i',
            'zip'              => '/zip|postal/i',
            'phone'            => '/phone|tel|telephone/i',
            'website'          => '/web|site|url|domain/i',
            'hours'            => '/hours|open/i',
            'source_name'      => '/source(?!.*id)/i',
            'source_record_id' => '/source.*id|record.*id|external.*id/i',
            'import_date'      => '/import.*date|extract.*date/i',
        ];
        $map = [];
        foreach ($headers as $h) {
            $map[$h] = '';
            foreach ($patterns as $field => $re) {
                if (preg_match($re, $h) === 1) {
                    $map[$h] = $field;
                    break;
                }
            }
        }
        return $map;
    }

    /**
     * Validate, normalise and duplicate-check every row. WRITES NOTHING.
     *
     * @param array<string,string> $mapping header => allowed field
     * @return array{records:array<int,array<string,mixed>>,report:array<string,int>,forbidden_columns:string[]}
     */
    public static function analyse(PDO $pdo, array $rows, array $mapping): array
    {
        $headers   = $rows[0];
        $forbidden = MerchantImportService::forbiddenColumns($headers);
        if ($forbidden !== []) {
            throw new RuntimeException('The file contains columns that Saveers never imports: ' . implode(', ', $forbidden));
        }

        $mapping = array_intersect($mapping, MerchantImportService::ALLOWED_FIELDS);
        $missingRequired = array_diff(MerchantImportService::REQUIRED_FIELDS, array_values($mapping));
        if ($missingRequired !== []) {
            throw new RuntimeException('These required fields are not mapped: ' . implode(', ', $missingRequired));
        }

        $records = [];
        $seen    = [];
        $total   = count($rows);
        for ($i = 1; $i < $total; $i++) {
            $mapped = [];
            foreach ($headers as $idx => $header) {
                $field = $mapping[$header] ?? '';
                if ($field !== '') {
                    $mapped[$field] = (string) ($rows[$i][$idx] ?? '');
                }
            }
            $result = MerchantImportService::processRow($mapped);
            $data   = $result['data'];
            $reasons = [];

            // In-file duplicates
            $nameZip = $data['name_key'] . '|' . (string) $data['zip'];
            $addrKey = MerchantImportService::addressKey((string) $data['street_address'], (string) ($data['zip'] ?? ''));
            foreach (['name_zip' => $nameZip, 'address' => $addrKey,
                      'phone' => (string) ($data['phone_e164'] ?? ''), 'domain' => (string) ($data['website_domain'] ?? '')] as $type => $key) {
                if ($key === '' || $key === '|') {
                    continue;
                }
                if (isset($seen[$type][$key])) {
                    $reasons[] = "Matches line {$seen[$type][$key]} in this file on {$type}.";
                } else {
                    $seen[$type][$key] = $i;
                }
            }

            // Duplicates already staged or listed
            foreach (self::existingMatches($pdo, $data) as $r) {
                $reasons[] = $r;
            }

            if ($reasons !== [] && $result['status'] !== 'rejected') {
                $result['status'] = 'possible_duplicate';
            }

            $records[] = [
                'source_line'       => $i + 1,
                'status'            => $result['status'],
                'data'              => $data,
                'issues'            => $result['issues'],
                'duplicate_reasons' => $reasons,
            ];
        }

        $report = ['received' => count($records), 'imported' => 0, 'needs_review' => 0, 'possible_duplicate' => 0, 'rejected' => 0];
        foreach ($records as $r) {
            $report[$r['status']] = ($report[$r['status']] ?? 0) + 1;
        }

        return ['records' => $records, 'report' => $report, 'forbidden_columns' => $forbidden];
    }

    /** @return string[] */
    private static function existingMatches(PDO $pdo, array $data): array
    {
        $out = [];
        $checks = [
            ['SELECT id FROM merchant_import_records WHERE name_key = :a AND zip = :b LIMIT 1',
                [':a' => $data['name_key'], ':b' => $data['zip']], 'a staged record with the same name and ZIP'],
            ['SELECT id FROM merchant_import_records WHERE phone_e164 = :a LIMIT 1',
                [':a' => $data['phone_e164']], 'a staged record with the same telephone number'],
            ['SELECT id FROM merchant_import_records WHERE website_domain = :a LIMIT 1',
                [':a' => $data['website_domain']], 'a staged record with the same website domain'],
            ['SELECT id FROM merchant_import_records WHERE source_name = :a AND source_record_id = :b LIMIT 1',
                [':a' => $data['source_name'], ':b' => $data['source_record_id']], 'a staged record with the same source record id'],
            ['SELECT id FROM merchants WHERE name = :a AND deleted_at IS NULL LIMIT 1',
                [':a' => $data['business_name']], 'an existing Saveers listing with the same business name'],
        ];
        foreach ($checks as [$sql, $params, $label]) {
            foreach ($params as $v) {
                if ($v === null || $v === '') {
                    continue 2;
                }
            }
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $id = $stmt->fetchColumn();
            if ($id !== false) {
                $out[] = "Held for review: matches {$label} (#{$id}). Records are never merged automatically.";
            }
        }
        return $out;
    }

    /**
     * Persist a batch and its staging records inside one transaction.
     * Creates NO merchant, deal, coupon, price or voucher.
     */
    public static function commit(PDO $pdo, string $filename, string $sourceName, ?string $licenseNote, array $mapping, array $analysis): array
    {
        $pdo->beginTransaction();
        try {
            $uuid = self::uuid();
            $stmt = $pdo->prepare(
                'INSERT INTO merchant_import_batches
                   (uuid, filename, source_name, source_license_note, dry_run, column_mapping,
                    total_received, total_valid, total_duplicates, total_rejected, total_review)
                 VALUES (:uuid, :file, :src, :note, 0, :map, :recv, :valid, :dup, :rej, :rev)'
            );
            $r = $analysis['report'];
            $stmt->execute([
                ':uuid'  => $uuid,
                ':file'  => $filename,
                ':src'   => $sourceName,
                ':note'  => $licenseNote,
                ':map'   => json_encode($mapping, JSON_UNESCAPED_SLASHES),
                ':recv'  => $r['received'] ?? 0,
                ':valid' => $r['imported'] ?? 0,
                ':dup'   => $r['possible_duplicate'] ?? 0,
                ':rej'   => $r['rejected'] ?? 0,
                ':rev'   => $r['needs_review'] ?? 0,
            ]);
            $batchId = (int) $pdo->lastInsertId();

            $ins = $pdo->prepare(
                'INSERT INTO merchant_import_records
                   (batch_id, source_line, status, business_name, name_key, category_key, category_raw,
                    street_address, city, state, zip, phone_e164, website_url, website_domain, hours_text,
                    source_name, source_record_id, image_path, image_source, issues, duplicate_reasons)
                 VALUES
                   (:batch, :line, :status, :name, :name_key, :cat, :cat_raw,
                    :street, :city, :state, :zip, :phone, :url, :domain, :hours,
                    :src, :src_id, :img, :img_src, :issues, :dups)'
            );
            foreach ($analysis['records'] as $rec) {
                $d = $rec['data'];
                $ins->execute([
                    ':batch'    => $batchId,
                    ':line'     => $rec['source_line'],
                    ':status'   => $rec['status'],
                    ':name'     => $d['business_name'] !== '' ? $d['business_name'] : '(missing)',
                    ':name_key' => $d['name_key'],
                    ':cat'      => $d['category_key'],
                    ':cat_raw'  => $d['category_raw'],
                    ':street'   => $d['street_address'],
                    ':city'     => $d['city'],
                    ':state'    => $d['state'] ?? 'XX',
                    ':zip'      => $d['zip'] ?? '00000',
                    ':phone'    => $d['phone_e164'],
                    ':url'      => $d['website_url'],
                    ':domain'   => $d['website_domain'],
                    ':hours'    => $d['hours_text'],
                    ':src'      => $d['source_name'],
                    ':src_id'   => $d['source_record_id'],
                    ':img'      => $d['image_path'],
                    ':img_src'  => 'saveers_generic_placeholder', // never merchant supplied
                    ':issues'   => json_encode($rec['issues'], JSON_UNESCAPED_SLASHES),
                    ':dups'     => json_encode($rec['duplicate_reasons'], JSON_UNESCAPED_SLASHES),
                ]);
            }

            $pdo->commit();
            return ['batch_id' => $batchId, 'batch_uuid' => $uuid, 'report' => $r];
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    /**
     * Approve one staged record: creates an UNCLAIMED merchant listing only.
     * Never sets a published/active state, never creates a deal or coupon.
     * Must be called inside a transaction by the caller.
     */
    public static function approveRecord(PDO $pdo, int $recordId, string $adminLabel, string $note = ''): array
    {
        $stmt = $pdo->prepare('SELECT * FROM merchant_import_records WHERE id = :id FOR UPDATE');
        $stmt->execute([':id' => $recordId]);
        $rec = $stmt->fetch();
        if (!$rec) {
            throw new RuntimeException('Record not found.');
        }
        if ($rec['status'] === 'rejected') {
            throw new RuntimeException('A rejected record cannot be approved.');
        }
        if (!empty($rec['merchant_id'])) {
            return ['record_id' => $recordId, 'merchant_id' => (int) $rec['merchant_id'], 'already' => true];
        }

        $slug = self::uniqueSlug($pdo, (string) $rec['business_name'], (string) $rec['zip']);
        $ins = $pdo->prepare(
            'INSERT INTO merchants
               (uuid, slug, name, website_url, public_phone, status, listing_status, listing_origin,
                import_record_id, import_source_name, import_source_record_id, imported_at, image_source, hero_image_path)
             VALUES
               (:uuid, :slug, :name, :url, :phone, :status, :listing, :origin,
                :rec, :src, :src_id, UTC_TIMESTAMP(), :img_src, :img)'
        );
        $ins->execute([
            ':uuid'    => self::uuid(),
            ':slug'    => $slug,
            ':name'    => $rec['business_name'],
            ':url'     => $rec['website_url'],
            ':phone'   => $rec['phone_e164'],
            ':status'  => 'pending',      // never 'approved'/published automatically
            ':listing' => 'unclaimed',
            ':origin'  => 'directory_import',
            ':rec'     => $recordId,
            ':src'     => $rec['source_name'],
            ':src_id'  => $rec['source_record_id'],
            ':img_src' => 'saveers_generic_placeholder',
            ':img'     => $rec['image_path'],
        ]);
        $merchantId = (int) $pdo->lastInsertId();

        $pdo->prepare(
            'UPDATE merchant_import_records
                SET status = :s, merchant_id = :m, reviewed_at = UTC_TIMESTAMP(), review_note = :n
              WHERE id = :id'
        )->execute([
            ':s' => 'unclaimed',
            ':m' => $merchantId,
            ':n' => substr($adminLabel . ': ' . $note, 0, 500),
            ':id' => $recordId,
        ]);

        return ['record_id' => $recordId, 'merchant_id' => $merchantId, 'already' => false];
    }

    private static function uniqueSlug(PDO $pdo, string $name, string $zip): string
    {
        $base = trim(preg_replace('/-+/', '-', preg_replace('/[^a-z0-9]+/', '-', strtolower($name)) ?? '') ?? '', '-');
        $base = $base !== '' ? $base : 'business';
        $slug = substr($base . '-' . substr(preg_replace('/\D/', '', $zip) ?? '', 0, 5), 0, 150);
        $check = $pdo->prepare('SELECT 1 FROM merchants WHERE slug = :s LIMIT 1');
        $candidate = $slug;
        $n = 1;
        while (true) {
            $check->execute([':s' => $candidate]);
            if ($check->fetchColumn() === false) {
                return $candidate;
            }
            $candidate = substr($slug, 0, 150) . '-' . (++$n);
        }
    }

    public static function uuid(): string
    {
        $b = random_bytes(16);
        $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
        $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
    }
}
