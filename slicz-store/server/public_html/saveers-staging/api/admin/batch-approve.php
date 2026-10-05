<?php
declare(strict_types=1);

/**
 * Approve several staged records in ONE transaction: either every listed
 * record becomes an unclaimed listing, or none of them do.
 * Possible duplicates and rejected records are always skipped and stay held.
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
    $ids  = array_values(array_filter(array_map('intval', (array) ($body['record_ids'] ?? [])), static fn(int $i) => $i > 0));
    $note = mb_substr(trim((string) ($body['note'] ?? '')), 0, 400);

    if ($ids === []) {
        Api::fail('invalid_request', 'Select at least one record.', 400);
    }
    if (count($ids) > 500) {
        Api::fail('too_many', 'Approve at most 500 records at a time.', 422);
    }

    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $stmt = $pdo->prepare("SELECT id, status FROM merchant_import_records WHERE id IN ($placeholders)");
    $stmt->execute($ids);
    $rows = $stmt->fetchAll();

    $eligible = [];
    $skipped  = [];
    foreach ($rows as $r) {
        if (in_array($r['status'], ['imported', 'needs_review', 'approved'], true)) {
            $eligible[] = (int) $r['id'];
        } else {
            $skipped[] = ['record_id' => (int) $r['id'], 'status' => $r['status'], 'reason' => 'held for individual review'];
        }
    }
    if ($eligible === []) {
        Api::fail('nothing_eligible', 'None of the selected records are eligible for batch approval.', 422);
    }

    $created = [];
    $pdo->beginTransaction();
    try {
        foreach ($eligible as $id) {
            $created[] = ImportPipeline::approveRecord($pdo, $id, Auth::label(), $note);
        }
        $pdo->prepare('UPDATE merchant_import_batches b
                          SET total_approved = (SELECT COUNT(*) FROM merchant_import_records r
                                                 WHERE r.batch_id = b.id AND r.status IN ("unclaimed","claimed"))')
            ->execute();
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        Saveers\Support\Logger::error('Batch approval rolled back', ['exception' => get_class($e)]);
        Api::fail('batch_failed', 'The batch was not approved. No changes were saved.', 409);
    }

    Api::audit($pdo, 'import.batch_approved', 'merchant_import_record', null, [
        'approved' => count($created),
        'skipped'  => count($skipped),
    ]);

    Api::ok([
        'approved'       => $created,
        'skipped'        => $skipped,
        'listing_status' => 'unclaimed',
        'published'      => false,
        'coupon_created' => false,
    ]);
});
