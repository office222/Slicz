<?php
declare(strict_types=1);

/**
 * Commit an import: creates ONLY an auditable batch and its staging records,
 * inside a single transaction. Creates no merchant listing, deal or coupon and
 * publishes nothing.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\ImportPipeline;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::requireAdmin($pdo);

    $file    = $_FILES['csv'] ?? null;
    $mapping = json_decode((string) ($_POST['mapping'] ?? '{}'), true);
    $source  = trim((string) ($_POST['source_name'] ?? ''));
    $license = trim((string) ($_POST['source_license_note'] ?? ''));

    if (!is_array($file) || !is_array($mapping)) {
        Api::fail('invalid_request', 'A CSV file and a column mapping are required.', 400);
    }
    if ($source === '' || mb_strlen($source) > 160) {
        Api::fail('invalid_request', 'Name the authorized source of this directory export.', 422);
    }
    if ($license === '') {
        Api::fail('invalid_request', 'Record how Saveers is authorized to use this source.', 422);
    }

    try {
        ImportPipeline::assertAcceptableUpload($file);
        $rows = ImportPipeline::parseCsv((string) file_get_contents($file['tmp_name']));
        $analysis = ImportPipeline::analyse($pdo, $rows, array_map('strval', $mapping));
        $result = ImportPipeline::commit(
            $pdo,
            ImportPipeline::sanitizeFilename((string) $file['name']),
            $source,
            mb_substr($license, 0, 2000),
            $mapping,
            $analysis
        );
    } catch (RuntimeException $e) {
        Api::fail('invalid_file', $e->getMessage(), 422);
    }

    Api::audit($pdo, 'import.commit', 'import_batch', $result['batch_id'], $result['report']);

    Api::ok([
        'batch_id'   => $result['batch_id'],
        'batch_uuid' => $result['batch_uuid'],
        'report'     => $result['report'],
        'published'  => false,
        'notice'     => 'Staged for review only. No listing is publicly visible and no coupon was created.',
    ], [], 201);
});
