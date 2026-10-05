<?php
declare(strict_types=1);

/**
 * Public "Claim this business" submission.
 *
 * Stores a PENDING request only. It never transfers ownership, never marks a
 * listing claimed, never creates an account, coupon, deal or voucher, and never
 * exposes any other claim record.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\ImportPipeline;
use Saveers\Services\MerchantImportService;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::throttlePublic($pdo, 'claim', 5, 3600);

    $b = Api::jsonBody();
    $str = static fn(string $k, int $max): string => mb_substr(trim((string) ($b[$k] ?? '')), 0, $max);

    $claimantName = $str('claimant_name', 160);
    $businessName = $str('business_name', 200);
    $role         = $str('claimant_role', 120);
    $explanation  = $str('explanation', 2000);
    $email        = $str('business_email', 255);
    $phoneRaw     = $str('business_phone', 40);
    $method       = $str('verification_method', 40);
    $merchantId   = isset($b['merchant_id']) ? (int) $b['merchant_id'] : 0;
    $confirmed    = ($b['authorization_confirmed'] ?? false) === true;

    $errors = [];
    if ($claimantName === '') $errors[] = 'Your full name is required.';
    if ($businessName === '') $errors[] = 'The business name is required.';
    if ($role === '')         $errors[] = 'Your role at the business is required.';
    if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) $errors[] = 'A valid business email address is required.';

    $phone = MerchantImportService::normalizePhone($phoneRaw);
    if ($phone === null) $errors[] = 'A valid business telephone number is required.';

    $methods = ['phone_call', 'business_email', 'postcard', 'documents', 'in_person'];
    if (!in_array($method, $methods, true)) $errors[] = 'Choose how you would like to verify ownership.';

    if (!$confirmed) $errors[] = 'You must confirm that you are authorized to act for this business.';

    if ($errors !== []) {
        Api::fail('validation_failed', implode(' ', $errors), 422);
    }

    $merchant = null;
    if ($merchantId > 0) {
        $stmt = $pdo->prepare('SELECT id FROM merchants WHERE id = :id AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([':id' => $merchantId]);
        $merchant = $stmt->fetchColumn();
        if ($merchant === false) {
            Api::fail('not_found', 'That listing could not be found.', 404);
        }
    }

    $uuid = ImportPipeline::uuid();
    $pdo->prepare(
        'INSERT INTO merchant_claims
           (uuid, merchant_id, claimant_name, business_name, business_phone, business_email,
            claimant_role, verification_method, explanation, authorization_confirmed, status,
            audit_note, submitted_ip_hash)
         VALUES
           (:uuid, :merchant, :name, :biz, :phone, :email, :role, :method, :why, 1, "pending", :audit, :ip)'
    )->execute([
        ':uuid'     => $uuid,
        ':merchant' => $merchantId > 0 ? $merchantId : null,
        ':name'     => $claimantName,
        ':biz'      => $businessName,
        ':phone'    => $phone,
        ':email'    => $email,
        ':role'     => $role,
        ':method'   => $method,
        ':why'      => $explanation !== '' ? $explanation : null,
        ':audit'    => 'Claim received ' . gmdate('c') . '. Ownership is NOT transferred by submission.',
        ':ip'       => hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? '')),
    ]);

    Api::ok([
        'reference'      => $uuid,
        'status'         => 'pending',
        'ownership'      => 'not_transferred',
        'listing_status' => 'unchanged',
        'message'        => 'Your claim is pending review by Saveers. Submitting a claim does not transfer ownership.',
    ], [], 201);
});
