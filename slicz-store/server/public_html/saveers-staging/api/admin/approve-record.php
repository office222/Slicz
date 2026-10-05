<?php
declare(strict_types=1);

/**
 * Approve one staged record. Creates an UNCLAIMED merchant listing only.
 * The browser cannot choose the status, the administrator identity, the image
 * source or any published state — all are decided here.
 */

require __DIR__ . '/../_init.php';

use Saveers\Auth;
use Saveers\Http\Api;
use Saveers\Services\ImportPipeline;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::requireAdmin($pdo);

    $body = Api::jsonBody();
    $id   = (int) ($body['record_id'] ?? 0);
    $note = mb_substr(trim((string) ($body['note'] ?? '')), 0, 400);
    if ($id <= 0) {
        Api::fail('invalid_request', 'A record identifier is required.', 400);
    }

    $pdo->beginTransaction();
    try {
        $result = ImportPipeline::approveRecord($pdo, $id, Auth::label(), $note);
        $pdo->prepare('UPDATE merchant_import_batches b
                          SET total_approved = (SELECT COUNT(*) FROM merchant_import_records r
                                                 WHERE r.batch_id = b.id AND r.status IN ("unclaimed","claimed"))
                        WHERE b.id = (SELECT batch_id FROM merchant_import_records WHERE id = :id)')
            ->execute([':id' => $id]);
        $pdo->commit();
    } catch (RuntimeException $e) {
        $pdo->rollBack();
        Api::fail('not_approved', $e->getMessage(), 422);
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    Api::audit($pdo, 'import.record_approved', 'merchant_import_record', $id, [
        'merchant_id' => $result['merchant_id'],
        'listing'     => 'unclaimed',
    ]);

    Api::ok($result + [
        'listing_status' => 'unclaimed',
        'published'      => false,
        'coupon_created' => false,
        'notice'         => 'Unclaimed listing created. Business information is not yet verified by the owner.',
    ]);
});
