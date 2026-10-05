<?php
declare(strict_types=1);

namespace Saveers\Services;

use PDO;
use Saveers\Config;
use Saveers\Http\Api;

/**
 * Payment boundary for Saveers.
 *
 * NO Saveers-owned Stripe account is connected. Nothing here charges a card,
 * contacts Stripe or pretends a payment succeeded.
 *
 * Verification rules — proof of payment can only come from:
 *   1. a SIGNATURE-VERIFIED Stripe webhook whose PaymentIntent amount, currency
 *      and order metadata match the server-calculated order, recorded once in
 *      payment_events (idempotent by provider + event id); or
 *   2. a synthetic staging payment, ONLY when STAGING_TEST_PAYMENTS=1 is set in
 *      the private environment. This is never enabled on a public deployment.
 *
 * A browser-supplied payment reference is never sufficient, and the amount
 * charged is always the server-calculated order total.
 */
final class PaymentGateway
{
    public const PROVIDER = 'stripe';

    public static function isActivated(): bool
    {
        $key = (string) Config::get('STRIPE_SECRET_KEY', '');
        return $key !== '' && !str_contains($key, 'REPLACE');
    }

    public static function testModeEnabled(): bool
    {
        return (string) Config::get('STAGING_TEST_PAYMENTS', '0') === '1';
    }

    /** Live card payment additionally requires a webhook signing secret. */
    public static function webhookReady(): bool
    {
        return self::isActivated() && StripeWebhookVerifier::secretConfigured();
    }

    public static function status(): array
    {
        $ready = self::webhookReady();
        return [
            'activated' => $ready,
            'provider'  => self::PROVIDER,
            'message'   => $ready
                ? 'Card payment is available.'
                : 'Payment activation is pending. No card can be charged and no coupon is issued yet.',
        ];
    }

    /**
     * Staging-only synthetic verification. Refused unless STAGING_TEST_PAYMENTS=1.
     *
     * @return array{verified:bool,transaction_id:int|null,duplicate:bool,message:string}
     */
    public static function verifyAndRecord(PDO $pdo, int $orderId, string $reference): array
    {
        if (!self::testModeEnabled()) {
            return [
                'verified'       => false,
                'transaction_id' => null,
                'duplicate'      => false,
                'message'        => 'A payment can only be confirmed by a signature-verified payment webhook.',
            ];
        }
        if (!str_starts_with($reference, 'test_')) {
            return [
                'verified'       => false,
                'transaction_id' => null,
                'duplicate'      => false,
                'message'        => 'That payment reference could not be verified.',
            ];
        }

        return self::record($pdo, $orderId, $reference);
    }

    /**
     * Handle a raw Stripe webhook request. Signature is verified first; nothing
     * is trusted from the body until it is.
     *
     * @return array{accepted:bool,code:string,message:string,order_id:int|null,duplicate:bool}
     */
    public static function handleStripeWebhook(PDO $pdo, string $payload, string $signatureHeader): array
    {
        $fail = static fn (string $code, string $message): array => [
            'accepted' => false, 'code' => $code, 'message' => $message, 'order_id' => null, 'duplicate' => false,
        ];

        if (!self::isActivated()) {
            return $fail('not_activated', 'Payments are not activated.');
        }

        $check = StripeWebhookVerifier::verify($payload, $signatureHeader);
        if (!$check['ok'] || $check['event'] === null) {
            return $fail($check['reason'], 'The payment notification could not be verified.');
        }
        $event = $check['event'];

        $type    = (string) $event['type'];
        $eventId = (string) $event['id'];
        $object  = (array) ($event['data']['object'] ?? []);

        $orderId  = (int) ($object['metadata']['order_id'] ?? 0);
        $amount   = (int) ($object['amount_received'] ?? $object['amount'] ?? 0);
        $currency = strtoupper((string) ($object['currency'] ?? ''));
        $intent   = (string) ($object['id'] ?? '');

        // Idempotent: the same event id is only ever acted on once.
        $insert = $pdo->prepare(
            'INSERT IGNORE INTO payment_events
               (provider, event_id, event_type, order_id, payment_intent, currency, amount_cents, signature_verified, created_at)
             VALUES (:p, :e, :t, :oid, :pi, :cur, :amt, 1, NOW())'
        );
        $insert->execute([
            ':p'   => self::PROVIDER,
            ':e'   => $eventId,
            ':t'   => $type,
            ':oid' => $orderId > 0 ? $orderId : null,
            ':pi'  => $intent !== '' ? $intent : null,
            ':cur' => $currency !== '' ? substr($currency, 0, 3) : null,
            ':amt' => $amount > 0 ? $amount : null,
        ]);
        if ($insert->rowCount() === 0) {
            return ['accepted' => true, 'code' => 'duplicate_event', 'message' => 'This payment notification was already handled.',
                    'order_id' => $orderId > 0 ? $orderId : null, 'duplicate' => true];
        }

        if ($type !== 'payment_intent.succeeded' && $type !== 'checkout.session.completed') {
            return ['accepted' => true, 'code' => 'ignored', 'message' => 'No action is taken for this notification.',
                    'order_id' => null, 'duplicate' => false];
        }
        if ($orderId <= 0) {
            return $fail('order_missing', 'The payment notification did not identify an order.');
        }

        $stmt = $pdo->prepare('SELECT total_charged_cents, currency FROM orders WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            return $fail('order_missing', 'The payment notification did not match an order.');
        }
        if ((int) $order['total_charged_cents'] !== $amount
            || strtoupper((string) $order['currency']) !== $currency) {
            return $fail('amount_mismatch', 'The payment amount did not match the order.');
        }

        $result = self::record($pdo, $orderId, $intent !== '' ? $intent : $eventId);
        if ($result['verified']) {
            $pdo->prepare('UPDATE payment_events SET processed_at = NOW() WHERE provider = :p AND event_id = :e')
                ->execute([':p' => self::PROVIDER, ':e' => $eventId]);
            (new VoucherService($pdo))->issueForOrder($orderId);
        }

        return [
            'accepted'  => $result['verified'],
            'code'      => $result['verified'] ? 'verified' : 'not_recorded',
            'message'   => $result['message'],
            'order_id'  => $orderId,
            'duplicate' => $result['duplicate'],
        ];
    }

    /**
     * Record a verified payment and mark the order paid — exactly once.
     *
     * @return array{verified:bool,transaction_id:int|null,duplicate:bool,message:string}
     */
    private static function record(PDO $pdo, int $orderId, string $reference): array
    {
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('SELECT * FROM orders WHERE id = :id FOR UPDATE');
            $stmt->execute([':id' => $orderId]);
            $order = $stmt->fetch();
            if (!$order) {
                $pdo->rollBack();
                return ['verified' => false, 'transaction_id' => null, 'duplicate' => false, 'message' => 'Unknown order.'];
            }

            $existing = $pdo->prepare(
                "SELECT id FROM transactions WHERE order_id = :oid AND kind = 'charge' AND status = 'succeeded' LIMIT 1"
            );
            $existing->execute([':oid' => $orderId]);
            $existingId = $existing->fetchColumn();
            if ($existingId !== false) {
                $pdo->commit();
                return [
                    'verified'       => true,
                    'transaction_id' => (int) $existingId,
                    'duplicate'      => true,
                    'message'        => 'This payment was already verified.',
                ];
            }

            $tx = $pdo->prepare(
                "INSERT INTO transactions (uuid, order_id, kind, status, amount_cents, currency, provider, provider_reference, processed_at)
                 VALUES (:uuid, :oid, 'charge', 'succeeded', :amt, :cur, :prov, :ref, NOW())"
            );
            $tx->execute([
                ':uuid' => Api::uuid(),
                ':oid'  => $orderId,
                // Always the server total. The caller never supplies an amount.
                ':amt'  => (int) $order['total_charged_cents'],
                ':cur'  => (string) $order['currency'],
                ':prov' => self::PROVIDER,
                ':ref'  => $reference,
            ]);
            $txId = (int) $pdo->lastInsertId();

            $pdo->prepare(
                "UPDATE orders SET status = 'paid', payment_status = 'verified', payment_reference = :ref, paid_at = NOW() WHERE id = :id"
            )->execute([':ref' => $reference, ':id' => $orderId]);

            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            return ['verified' => false, 'transaction_id' => null, 'duplicate' => false, 'message' => 'The payment could not be recorded.'];
        }

        return ['verified' => true, 'transaction_id' => $txId, 'duplicate' => false, 'message' => 'Payment verified.'];
    }
}
