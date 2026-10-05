<?php
declare(strict_types=1);

namespace Saveers\Services;

use PDO;
use Saveers\Http\Api;

/**
 * Storefront → Saveers MySQL catalog synchronisation.
 *
 * The storefront catalog still lives in the previously hosted backend. Checkout
 * is served exclusively from Saveers MySQL, so every storefront merchant and
 * deal that should be purchasable must have a MySQL counterpart keyed by a
 * STABLE SOURCE ID:
 *
 *     merchants.source_system + merchants.source_record_id
 *     deals.source_system     + deals.source_record_id
 *
 * Only an authenticated administrator may synchronise. The browser can never
 * reach this class, and no price submitted by a shopper is ever accepted:
 * prices arrive only through this administrator-controlled import and are
 * afterwards read from MySQL alone.
 *
 * A deal becomes purchasable only when checkout_enabled = 1, which this service
 * sets solely when the record is complete (claim price, offer price, merchant,
 * title, slug). Unsynced storefront deals stay unpurchasable.
 */
final class CatalogSyncService
{
    public const DEFAULT_SOURCE = 'storefront';

    public function __construct(private PDO $pdo)
    {
    }

    /**
     * Synchronise a batch of storefront records.
     *
     * @param array<int,array<string,mixed>> $records
     * @return array<string,mixed>
     */
    public function sync(array $records, string $sourceSystem = self::DEFAULT_SOURCE, bool $dryRun = false): array
    {
        $sourceSystem = substr(trim($sourceSystem) ?: self::DEFAULT_SOURCE, 0, 40);

        $report  = ['received' => count($records), 'merchants_linked' => 0, 'deals_created' => 0, 'deals_updated' => 0, 'rejected' => 0];
        $results = [];

        foreach ($records as $raw) {
            $row = $this->normalise($raw);
            if ($row['issues'] !== []) {
                $report['rejected']++;
                $results[] = ['source_record_id' => $row['source_record_id'], 'status' => 'rejected', 'issues' => $row['issues']];
                continue;
            }
            if ($dryRun) {
                $results[] = ['source_record_id' => $row['source_record_id'], 'status' => 'would_sync', 'issues' => []];
                continue;
            }

            $this->pdo->beginTransaction();
            try {
                $merchantId = $this->upsertMerchant($row, $sourceSystem);
                $report['merchants_linked']++;
                $created = $this->upsertDeal($row, $sourceSystem, $merchantId);
                $created ? $report['deals_created']++ : $report['deals_updated']++;
                $this->pdo->commit();
                $results[] = [
                    'source_record_id' => $row['source_record_id'],
                    'status'           => $created ? 'created' : 'updated',
                    'issues'           => [],
                ];
            } catch (\Throwable $e) {
                if ($this->pdo->inTransaction()) {
                    $this->pdo->rollBack();
                }
                $report['rejected']++;
                $results[] = [
                    'source_record_id' => $row['source_record_id'],
                    'status'           => 'rejected',
                    'issues'           => ['The record could not be stored.'],
                ];
            }
        }

        return ['source_system' => $sourceSystem, 'dry_run' => $dryRun, 'report' => $report, 'records' => $results];
    }

    /**
     * Which of these storefront references are purchasable from MySQL?
     *
     * @param array<int,string> $refs
     * @return array<int,array<string,mixed>>
     */
    public function availability(array $refs): array
    {
        $out = [];
        foreach ($refs as $ref) {
            $ref = trim((string) $ref);
            if ($ref === '') {
                continue;
            }
            $stmt = $this->pdo->prepare(
                'SELECT d.slug, d.status, d.checkout_enabled, d.ends_at, d.inventory_total, d.inventory_claimed
                   FROM deals d
                  WHERE d.deleted_at IS NULL AND (d.slug = :a OR d.source_record_id = :b OR d.uuid = :c)
                  LIMIT 1'
            );
            $stmt->execute([':a' => $ref, ':b' => $ref, ':c' => $ref]);
            $deal = $stmt->fetch();

            if (!$deal) {
                $out[] = ['deal' => $ref, 'purchasable' => false, 'reason' => 'awaiting_sync',
                          'message' => 'Checkout for this coupon is awaiting listing synchronisation.'];
                continue;
            }
            if ((int) $deal['checkout_enabled'] !== 1) {
                $out[] = ['deal' => $ref, 'purchasable' => false, 'reason' => 'awaiting_sync',
                          'message' => 'Checkout for this coupon is awaiting listing synchronisation.'];
                continue;
            }
            if ((string) $deal['status'] !== 'active') {
                $out[] = ['deal' => $ref, 'purchasable' => false, 'reason' => 'inactive',
                          'message' => 'That coupon is not on sale right now.'];
                continue;
            }
            if (!empty($deal['ends_at']) && strtotime((string) $deal['ends_at']) < time()) {
                $out[] = ['deal' => $ref, 'purchasable' => false, 'reason' => 'expired',
                          'message' => 'That coupon has expired.'];
                continue;
            }
            if ($deal['inventory_total'] !== null
                && (int) $deal['inventory_total'] - (int) $deal['inventory_claimed'] <= 0) {
                $out[] = ['deal' => $ref, 'purchasable' => false, 'reason' => 'out_of_stock',
                          'message' => 'That coupon is sold out.'];
                continue;
            }
            $out[] = ['deal' => $ref, 'purchasable' => true, 'reason' => 'ok', 'message' => ''];
        }
        return $out;
    }

    /** @return array<string,mixed> */
    private function normalise(array $raw): array
    {
        $issues = [];
        $str = static fn (string $k, int $len): string => substr(trim((string) ($raw[$k] ?? '')), 0, $len);

        $sourceRecordId = $str('source_record_id', 191);
        $merchantSource = $str('merchant_source_record_id', 191);
        $merchantName   = $str('merchant_name', 200);
        $title          = $str('title', 255);
        $slug           = strtolower($str('slug', 200));

        $claim   = (int) round((float) ($raw['claim_price_cents'] ?? 0));
        $offer   = (int) round((float) ($raw['offer_price_cents'] ?? 0));
        $regular = (int) round((float) ($raw['regular_price_cents'] ?? 0));

        if ($sourceRecordId === '') $issues[] = 'A stable source id is required.';
        if ($merchantSource === '') $issues[] = 'A stable merchant source id is required.';
        if ($merchantName === '')   $issues[] = 'A merchant name is required.';
        if ($title === '')          $issues[] = 'A coupon title is required.';
        if ($slug === '')           $issues[] = 'A coupon slug is required.';
        if ($claim <= 0)            $issues[] = 'A coupon claim price is required.';
        if ($offer < 0 || $regular < 0) $issues[] = 'Prices cannot be negative.';

        return [
            'source_record_id'          => $sourceRecordId,
            'merchant_source_record_id' => $merchantSource,
            'merchant_name'             => $merchantName,
            'merchant_slug'             => strtolower($str('merchant_slug', 160)) ?: $this->slugify($merchantName),
            'title'                     => $title,
            'slug'                      => $slug,
            'tagline'                   => $str('tagline', 255),
            'description'               => (string) ($raw['description'] ?? ''),
            'fine_print'                => (string) ($raw['fine_print'] ?? ''),
            'claim_price_cents'         => $claim,
            'offer_price_cents'         => $offer,
            'regular_price_cents'       => $regular,
            'inventory_total'           => isset($raw['inventory_total']) && $raw['inventory_total'] !== null
                                              ? max(0, (int) $raw['inventory_total']) : null,
            'max_per_customer'          => max(1, (int) ($raw['max_per_customer'] ?? 2)),
            'starts_at'                 => $this->dateOrNull($raw['starts_at'] ?? null),
            'ends_at'                   => $this->dateOrNull($raw['ends_at'] ?? null),
            'status'                    => in_array((string) ($raw['status'] ?? 'active'), ['active', 'paused', 'expired', 'draft'], true)
                                              ? (string) ($raw['status'] ?? 'active') : 'draft',
            'issues'                    => $issues,
        ];
    }

    private function upsertMerchant(array $row, string $source): int
    {
        $stmt = $this->pdo->prepare(
            'SELECT id FROM merchants WHERE source_system = :s AND source_record_id = :r LIMIT 1'
        );
        $stmt->execute([':s' => $source, ':r' => $row['merchant_source_record_id']]);
        $id = $stmt->fetchColumn();
        if ($id !== false) {
            $this->pdo->prepare('UPDATE merchants SET name = :n, synced_at = NOW() WHERE id = :id')
                ->execute([':n' => $row['merchant_name'], ':id' => (int) $id]);
            return (int) $id;
        }

        $slug = $this->uniqueSlug('merchants', $row['merchant_slug']);
        $this->pdo->prepare(
            "INSERT INTO merchants (uuid, slug, source_system, source_record_id, synced_at, name, status)
             VALUES (:u, :slug, :s, :r, NOW(), :n, 'approved')"
        )->execute([
            ':u'    => Api::uuid(),
            ':slug' => $slug,
            ':s'    => $source,
            ':r'    => $row['merchant_source_record_id'],
            ':n'    => $row['merchant_name'],
        ]);
        return (int) $this->pdo->lastInsertId();
    }

    /** @return bool true when the deal was created */
    private function upsertDeal(array $row, string $source, int $merchantId): bool
    {
        $enabled = ($row['claim_price_cents'] > 0 && $row['status'] === 'active') ? 1 : 0;

        $stmt = $this->pdo->prepare('SELECT id FROM deals WHERE source_system = :s AND source_record_id = :r LIMIT 1');
        $stmt->execute([':s' => $source, ':r' => $row['source_record_id']]);
        $id = $stmt->fetchColumn();

        $params = [
            ':mid'     => $merchantId,
            ':title'   => $row['title'],
            ':tag'     => $row['tagline'] ?: null,
            ':desc'    => $row['description'] ?: null,
            ':fp'      => $row['fine_print'] ?: null,
            ':cp'      => $row['claim_price_cents'] / 100,
            ':cpc'     => $row['claim_price_cents'],
            ':op'      => $row['offer_price_cents'] / 100,
            ':rp'      => $row['regular_price_cents'] / 100,
            ':status'  => $row['status'],
            ':starts'  => $row['starts_at'],
            ':ends'    => $row['ends_at'],
            ':inv'     => $row['inventory_total'],
            ':max'     => $row['max_per_customer'],
            ':enabled' => $enabled,
        ];

        if ($id !== false) {
            $sql = 'UPDATE deals SET merchant_id = :mid, title = :title, tagline = :tag, description = :desc,
                       fine_print = :fp, claim_price = :cp, claim_price_cents = :cpc, offer_price = :op,
                       regular_price = :rp, status = :status, starts_at = :starts, ends_at = :ends,
                       inventory_total = :inv, max_per_customer = :max, checkout_enabled = :enabled,
                       synced_at = NOW()
                     WHERE id = :id';
            $this->pdo->prepare($sql)->execute($params + [':id' => (int) $id]);
            return false;
        }

        $sql = 'INSERT INTO deals (uuid, merchant_id, slug, source_system, source_record_id, synced_at,
                    checkout_enabled, title, tagline, description, fine_print, claim_price, claim_price_cents,
                    offer_price, regular_price, status, starts_at, ends_at, inventory_total, max_per_customer)
                VALUES (:u, :mid, :slug, :s, :r, NOW(), :enabled, :title, :tag, :desc, :fp, :cp, :cpc,
                    :op, :rp, :status, :starts, :ends, :inv, :max)';
        $this->pdo->prepare($sql)->execute($params + [
            ':u'    => Api::uuid(),
            ':slug' => $this->uniqueSlug('deals', $row['slug']),
            ':s'    => $source,
            ':r'    => $row['source_record_id'],
        ]);
        return true;
    }

    private function uniqueSlug(string $table, string $slug): string
    {
        $slug = $this->slugify($slug) ?: 'record';
        $base = $slug;
        $n    = 1;
        $stmt = $this->pdo->prepare("SELECT id FROM {$table} WHERE slug = :s LIMIT 1");
        while (true) {
            $stmt->execute([':s' => $slug]);
            if ($stmt->fetchColumn() === false) {
                return $slug;
            }
            $slug = substr($base, 0, 150) . '-' . (++$n);
        }
    }

    private function slugify(string $value): string
    {
        $value = strtolower(trim($value));
        $value = preg_replace('/[^a-z0-9]+/', '-', $value) ?? '';
        return trim($value, '-');
    }

    private function dateOrNull(mixed $value): ?string
    {
        if (!is_string($value) || trim($value) === '') {
            return null;
        }
        $ts = strtotime($value);
        return $ts === false ? null : date('Y-m-d H:i:s', $ts);
    }
}
