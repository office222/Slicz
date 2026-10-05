<?php
declare(strict_types=1);

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;

Api::requireMethod('GET');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::requireAdmin($pdo);

    $limit  = min(100, max(1, (int) ($_GET['limit'] ?? 25)));
    $offset = max(0, (int) ($_GET['offset'] ?? 0));

    $stmt = $pdo->prepare(
        'SELECT id, uuid, filename, source_name, source_license_note, dry_run,
                total_received, total_valid, total_duplicates, total_rejected,
                total_review, total_approved, total_published, created_at
           FROM merchant_import_batches
          ORDER BY id DESC
          LIMIT :limit OFFSET :offset'
    );
    $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $stmt->execute();

    $total = (int) $pdo->query('SELECT COUNT(*) FROM merchant_import_batches')->fetchColumn();

    Api::ok($stmt->fetchAll(), ['total' => $total, 'limit' => $limit, 'offset' => $offset]);
});
