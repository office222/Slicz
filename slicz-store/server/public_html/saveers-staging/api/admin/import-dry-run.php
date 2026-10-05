<?php
declare(strict_types=1);

/**
 * Full validation, normalisation and duplicate detection.
 * GUARANTEE: no batch, record, merchant, listing, deal or coupon is written.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\ImportPipeline;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::requireAdmin($pdo);

    $file = $_FILES['csv'] ?? null;
    $mapping = json_decode((string) ($_POST['mapping'] ?? '{}'), true);
    if (!is_array($file) || !is_array($mapping)) {
        Api::fail('invalid_request', 'A CSV file and a column mapping are required.', 400);
    }

    try {
        ImportPipeline::assertAcceptableUpload($file);
        $rows = ImportPipeline::parseCsv((string) file_get_contents($file['tmp_name']));
        $analysis = ImportPipeline::analyse($pdo, $rows, array_map('strval', $mapping));
    } catch (RuntimeException $e) {
        Api::fail('invalid_file', $e->getMessage(), 422);
    }

    Api::audit($pdo, 'import.dry_run', 'import', null, [
        'filename' => ImportPipeline::sanitizeFilename((string) $file['name']),
        'received' => $analysis['report']['received'],
    ]);

    Api::ok([
        'dry_run' => true,
        'writes'  => 'none',
        'report'  => $analysis['report'],
        'records' => $analysis['records'],
        'notice'  => 'Dry run only. Nothing was saved and nothing is publicly visible.',
    ]);
});
