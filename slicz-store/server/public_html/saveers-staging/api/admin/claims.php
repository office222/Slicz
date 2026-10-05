<?php
declare(strict_types=1);

/**
 * GET  — list claim requests for the review queue.
 * POST — record an administrator decision with date, reviewer and audit note.
 *
 * Approving a claim marks the listing Claimed; it never creates a coupon,
 * deal, price or voucher and never grants an account automatically.
 */

require __DIR__ . '/../_init.php';

use Saveers\Auth;
use Saveers\Http\Api;

Api::requireMethod('GET', 'POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::requireAdmin($pdo);

    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
        $allowed = ['pending', 'more_info_requested', 'approved', 'rejected'];
        $status  = (string) ($_GET['status'] ?? '');
        $limit   = min(200, max(1, (int) ($_GET['limit'] ?? 100)));

        $sql = 'SELECT id, uuid, merchant_id, import_record_id, claimant_name, business_name,
                       business_phone, business_email, claimant_role, verification_method,
                       explanation, authorization_confirmed, status, submitted_at,
                       decided_at, decided_by, decision_note, audit_note
                  FROM merchant_claims';
        $params = [];
        if (in_array($status, $allowed, true)) {
            $sql .= ' WHERE status = :s';
            $params[':s'] = $status;
        }
        $sql .= ' ORDER BY submitted_at DESC LIMIT :limit';
        $stmt = $pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->execute();
        Api::ok($stmt->fetchAll(), ['limit' => $limit]);
    }

    $body     = Api::jsonBody();
    $claimId  = (int) ($body['claim_id'] ?? 0);
    $decision = (string) ($body['decision'] ?? '');
    $note     = mb_substr(trim((string) ($body['note'] ?? '')), 0, 500);

    if ($claimId <= 0 || !in_array($decision, ['approved', 'rejected', 'more_info_requested'], true)) {
        Api::fail('invalid_request', 'A claim and a valid decision are required.', 400);
    }
    if ($note === '') {
        Api::fail('invalid_request', 'Record a reason for the decision.', 422);
    }

    $stmt = $pdo->prepare('SELECT id, merchant_id, status FROM merchant_claims WHERE id = :id');
    $stmt->execute([':id' => $claimId]);
    $claim = $stmt->fetch();
    if (!$claim) {
        Api::fail('not_found', 'That claim no longer exists.', 404);
    }
    if (in_array($claim['status'], ['approved', 'rejected'], true)) {
        Api::fail('already_decided', 'That claim has already been decided.', 409);
    }

    $auditLine = sprintf('%s by %s at %s: %s', $decision, Auth::label(), gmdate('c'), $note);

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            'UPDATE merchant_claims
                SET status = :s, decided_at = UTC_TIMESTAMP(), decision_note = :n,
                    audit_note = CONCAT(COALESCE(audit_note, ""), :a)
              WHERE id = :id'
        )->execute([':s' => $decision, ':n' => $note, ':a' => "\n" . $auditLine, ':id' => $claimId]);

        if ($decision === 'approved' && !empty($claim['merchant_id'])) {
            $pdo->prepare('UPDATE merchants SET listing_status = "claimed", owner_verified_at = UTC_TIMESTAMP() WHERE id = :m')
                ->execute([':m' => (int) $claim['merchant_id']]);
            $pdo->prepare('UPDATE merchant_import_records SET status = "claimed" WHERE merchant_id = :m')
                ->execute([':m' => (int) $claim['merchant_id']]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    Api::audit($pdo, 'claim.decided', 'merchant_claim', $claimId, ['decision' => $decision]);

    Api::ok([
        'claim_id'       => $claimId,
        'status'         => $decision,
        'decided_by'     => Auth::label(),
        'audit_note'     => $auditLine,
        'coupon_created' => false,
    ]);
});
