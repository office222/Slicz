<?php
declare(strict_types=1);

/** Header inspection and column-mapping suggestions. Writes nothing. */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\ImportPipeline;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::requireAdmin($pdo);

    $file = $_FILES['csv'] ?? null;
    if (!is_array($file)) {
        Api::fail('missing_file', 'Attach a CSV directory export.', 400);
    }
    try {
        ImportPipeline::assertAcceptableUpload($file);
        $rows = ImportPipeline::parseCsv((string) file_get_contents($file['tmp_name']));
        $preview = ImportPipeline::preview($rows);
    } catch (RuntimeException $e) {
        Api::fail('invalid_file', $e->getMessage(), 422);
    }

    Api::audit($pdo, 'import.preview', 'import', null, [
        'filename' => ImportPipeline::sanitizeFilename((string) $file['name']),
        'rows'     => $preview['total_rows'],
    ]);

    Api::ok($preview + ['writes' => 'none']);
});
