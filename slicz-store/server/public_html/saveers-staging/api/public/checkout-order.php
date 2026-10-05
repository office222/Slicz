<?php
declare(strict_types=1);

/**
 * Create a PENDING order from a server-calculated quote.
 *
 * Never marks an order paid, never charges a card and never issues a voucher.
 * Repeating the same idempotency key returns the same order instead of
 * creating a duplicate.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\CheckoutException;
use Saveers\Services\CheckoutService;
use Saveers\Services\PaymentGateway;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::throttlePublic($pdo, 'checkout', 30, 3600);

    $body  = Api::jsonBody();
    $items = [];
    foreach ((array) ($body['items'] ?? []) as $raw) {
        $items[] = [
            'deal'     => (string) ($raw['deal'] ?? $raw['slug'] ?? $raw['deal_id'] ?? ''),
            'quantity' => (int) ($raw['quantity'] ?? 1),
        ];
    }

    $buyer = [
        'email' => (string) ($body['email'] ?? ''),
        'name'  => mb_substr((string) ($body['name'] ?? ''), 0, 160),
    ];
    $key = (string) ($body['idempotency_key'] ?? '');

    try {
        $order = (new CheckoutService($pdo))->createOrder($items, $buyer, $key);
    } catch (CheckoutException $e) {
        Api::fail($e->errorCode(), $e->getMessage(), 422);
    }

    $order['payment'] = PaymentGateway::status();
    $order['vouchers'] = [];
    Api::ok($order, [], 201);
});
