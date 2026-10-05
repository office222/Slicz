<?php
declare(strict_types=1);

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;

Api::requireMethod('GET');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::requireAdmin($pdo);

    $batchId = (int) ($_GET['batch_id'] ?? 0);
    if ($batchId <= 0) {
        Api::fail('invalid_request', 'A batch identifier is required.', 400);
    }

    $allowed = ['imported', 'needs_review', 'possible_duplicate', 'rejected', 'approved', 'unclaimed', 'claimed', 'archived'];
    $status  = (string) ($_GET['status'] ?? '');
    $limit   = min(200, max(1, (int) ($_GET['limit'] ?? 100)));
    $offset  = max(0, (int) ($_GET['offset'] ?? 0));

    $sql = 'SELECT id, batch_id, source_line, status, business_name, category_key, street_address,
                   city, state, zip, phone_e164, website_url, website_domain, hours_text,
                   source_name, source_record_id, image_path, image_source, issues, duplicate_reasons,
                   merchant_id, reviewed_at, review_note, created_at
              FROM merchant_import_records
             WHERE batch_id = :batch';
    $params = [':batch' => $batchId];
    if (in_array($status, $allowed, true)) {
        $sql .= ' AND status = :status';
        $params[':status'] = $status;
    }
    $sql .= ' ORDER BY source_line ASC LIMIT :limit OFFSET :offset';

    $stmt = $pdo->prepare($sql);
    foreach ($params as $k => $v) {
        $stmt->bindValue($k, $v);
    }
    $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $stmt->execute();

    Api::ok($stmt->fetchAll(), ['batch_id' => $batchId, 'limit' => $limit, 'offset' => $offset]);
});
