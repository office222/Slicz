<?php
declare(strict_types=1);

namespace Saveers\Services;

use Saveers\Config;

/**
 * Stripe webhook signature verification.
 *
 * NOTHING here contacts Stripe and no Stripe account is connected. This class
 * exists so that, when Saveers later activates payments, proof of payment can
 * ONLY come from a signature-verified Stripe webhook — never from a payment
 * reference supplied by a browser and never from the mere presence of a key.
 *
 * Verification follows the documented Stripe scheme:
 *   Stripe-Signature: t=<timestamp>,v1=<hex hmac sha256 of "t.payload">
 * signed with the endpoint's STRIPE_WEBHOOK_SECRET, compared in constant time,
 * inside a replay tolerance window.
 */
final class StripeWebhookVerifier
{
    public const TOLERANCE_SECONDS = 300;

    public static function secretConfigured(): bool
    {
        $secret = (string) Config::get('STRIPE_WEBHOOK_SECRET', '');
        return $secret !== '' && !str_contains($secret, 'REPLACE');
    }

    /**
     * @return array{ok:bool,reason:string,event:array<string,mixed>|null}
     */
    public static function verify(string $payload, string $signatureHeader, ?int $now = null): array
    {
        $secret = (string) Config::get('STRIPE_WEBHOOK_SECRET', '');
        if (!self::secretConfigured()) {
            return ['ok' => false, 'reason' => 'webhook_secret_missing', 'event' => null];
        }

        $timestamp = null;
        $signatures = [];
        foreach (explode(',', $signatureHeader) as $part) {
            $pair = explode('=', trim($part), 2);
            if (count($pair) !== 2) {
                continue;
            }
            if ($pair[0] === 't') {
                $timestamp = (int) $pair[1];
            } elseif ($pair[0] === 'v1') {
                $signatures[] = $pair[1];
            }
        }
        if ($timestamp === null || $signatures === []) {
            return ['ok' => false, 'reason' => 'signature_malformed', 'event' => null];
        }

        $now ??= time();
        if (abs($now - $timestamp) > self::TOLERANCE_SECONDS) {
            return ['ok' => false, 'reason' => 'signature_expired', 'event' => null];
        }

        $expected = hash_hmac('sha256', $timestamp . '.' . $payload, $secret);
        $match    = false;
        foreach ($signatures as $candidate) {
            if (hash_equals($expected, $candidate)) {
                $match = true;
            }
        }
        if (!$match) {
            return ['ok' => false, 'reason' => 'signature_mismatch', 'event' => null];
        }

        $event = json_decode($payload, true);
        if (!is_array($event) || !isset($event['id'], $event['type'])) {
            return ['ok' => false, 'reason' => 'payload_unreadable', 'event' => null];
        }

        return ['ok' => true, 'reason' => 'verified', 'event' => $event];
    }
}
