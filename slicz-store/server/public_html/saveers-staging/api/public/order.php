<?php
declare(strict_types=1);

/**
 * Read one order and its vouchers. The order UUID plus the buyer email must
 * both match; no other customer information is exposed.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\CheckoutService;
use Saveers\Services\PaymentGateway;
use Saveers\Services\VoucherService;

Api::requireMethod('GET');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::throttlePublic($pdo, 'order_read', 120, 3600);

    $uuid  = (string) ($_GET['uuid'] ?? '');
    $email = strtolower(trim((string) ($_GET['email'] ?? '')));
    if ($uuid === '' || $email === '') {
        Api::fail('invalid_request', 'That order could not be opened.', 400);
    }

    $stmt = $pdo->prepare('SELECT id, email FROM orders WHERE uuid = :u LIMIT 1');
    $stmt->execute([':u' => $uuid]);
    $row = $stmt->fetch();
    if (!$row || !hash_equals(strtolower((string) $row['email']), $email)) {
        Api::fail('not_found', 'That order could not be opened.', 404);
    }

    $orderId = (int) $row['id'];
    $order   = (new CheckoutService($pdo))->orderSummary($orderId);
    $order['vouchers'] = (new VoucherService($pdo))->listForOrder($orderId);
    $order['payment']  = PaymentGateway::status();

    Api::ok($order);
});
