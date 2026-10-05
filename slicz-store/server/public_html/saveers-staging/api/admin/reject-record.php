<?php
declare(strict_types=1);

require __DIR__ . '/../_init.php';

use Saveers\Auth;
use Saveers\Http\Api;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::requireAdmin($pdo);

    $body = Api::jsonBody();
    $id   = (int) ($body['record_id'] ?? 0);
    $note = mb_substr(trim((string) ($body['note'] ?? '')), 0, 400);
    if ($id <= 0 || $note === '') {
        Api::fail('invalid_request', 'A record identifier and a reason are required.', 400);
    }

    $stmt = $pdo->prepare('SELECT merchant_id FROM merchant_import_records WHERE id = :id');
    $stmt->execute([':id' => $id]);
    $row = $stmt->fetch();
    if (!$row) {
        Api::fail('not_found', 'That record no longer exists.', 404);
    }
    if (!empty($row['merchant_id'])) {
        Api::fail('already_listed', 'That record already created a listing and must be archived instead.', 409);
    }

    $pdo->prepare('UPDATE merchant_import_records
                      SET status = "rejected", reviewed_at = UTC_TIMESTAMP(), review_note = :n
                    WHERE id = :id')
        ->execute([':n' => Auth::label() . ': ' . $note, ':id' => $id]);

    Api::audit($pdo, 'import.record_rejected', 'merchant_import_record', $id, []);

    Api::ok(['record_id' => $id, 'status' => 'rejected']);
});
