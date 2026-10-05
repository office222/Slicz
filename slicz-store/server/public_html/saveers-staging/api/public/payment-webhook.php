<?php
declare(strict_types=1);

/**
 * Stripe payment webhook — the ONLY way a real payment can ever be confirmed.
 *
 * The raw body is verified against the endpoint signing secret before anything
 * in it is read. The PaymentIntent amount, currency and order metadata must
 * match the server-calculated order, and each event is acted on exactly once.
 *
 * No Stripe account is connected yet, so every call is currently refused.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\PaymentGateway;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::throttlePublic($pdo, 'payment_webhook', 300, 3600);

    $payload   = (string) file_get_contents('php://input');
    $signature = (string) ($_SERVER['HTTP_STRIPE_SIGNATURE'] ?? '');

    if ($payload === '' || $signature === '') {
        Api::fail('signature_missing', 'The payment notification could not be verified.', 400);
    }

    $result = PaymentGateway::handleStripeWebhook($pdo, $payload, $signature);
    Api::audit($pdo, 'payment.webhook', 'order', $result['order_id'], ['code' => $result['code']]);

    if (!$result['accepted']) {
        Api::fail($result['code'], $result['message'], 400);
    }

    Api::ok(['status' => $result['code'], 'duplicate' => $result['duplicate']]);
});
