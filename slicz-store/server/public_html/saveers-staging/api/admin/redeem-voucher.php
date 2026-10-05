<?php
declare(strict_types=1);

/**
 * Redeem a voucher. Protected: requires the staging administrator session and a
 * valid CSRF token. A voucher redeems exactly once, only for its own merchant,
 * and only when its order payment is verified.
 *
 * Saveers never collects the discounted merchant offer price. The amount due to
 * the merchant is recorded for the record only.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\VoucherService;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::requireAdmin($pdo);

    $body       = Api::jsonBody();
    $code       = (string) ($body['code'] ?? '');
    $merchantId = (int) ($body['merchant_id'] ?? 0);
    $notes      = isset($body['notes']) ? (string) $body['notes'] : null;

    if ($merchantId <= 0) {
        Api::fail('invalid_request', 'Choose the business redeeming this voucher.', 422);
    }

    $result = (new VoucherService($pdo))->redeem($code, $merchantId, null, $notes);
    Api::audit($pdo, 'voucher.redeem_attempt', 'voucher', null, ['result' => $result['code']]);

    if (!$result['ok']) {
        Api::fail($result['code'], $result['message'], 409);
    }

    Api::ok([
        'status'  => 'redeemed',
        'voucher' => $result['voucher'],
        'message' => $result['message'],
    ]);
});
