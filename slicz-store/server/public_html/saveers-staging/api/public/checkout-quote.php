<?php
declare(strict_types=1);

/**
 * Server-authoritative checkout quote.
 *
 * The browser sends deal identifiers and quantities only. Prices, fees and
 * totals submitted by the browser are ignored. Saveers charges the coupon claim
 * price plus the processing fee; the discounted merchant offer price is paid
 * directly to the merchant at redemption.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\CheckoutException;
use Saveers\Services\CheckoutService;
use Saveers\Services\PaymentGateway;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::throttlePublic($pdo, 'quote', 120, 3600);

    $body  = Api::jsonBody();
    $items = [];
    foreach ((array) ($body['items'] ?? []) as $raw) {
        $items[] = [
            'deal'     => (string) ($raw['deal'] ?? $raw['slug'] ?? $raw['deal_id'] ?? ''),
            'quantity' => (int) ($raw['quantity'] ?? 1),
        ];
    }

    try {
        $quote = (new CheckoutService($pdo))->quote($items);
    } catch (CheckoutException $e) {
        Api::fail($e->errorCode(), $e->getMessage(), 422);
    }

    $quote['payment'] = PaymentGateway::status();
    Api::ok($quote);
});
