<?php
declare(strict_types=1);

namespace Saveers\Http;

use Saveers\Config;

/**
 * Consistent JSON success/error envelopes plus security headers.
 *
 * Success: {"success":true,"data":...,"meta":{...},"request_id":"..."}
 * Error:   {"success":false,"error":{"code":"...","message":"..."},"request_id":"..."}
 */
final class Response
{
    private static string $requestId = '';

    public static function requestId(): string
    {
        if (self::$requestId === '') {
            self::$requestId = bin2hex(random_bytes(16));
        }
        return self::$requestId;
    }

    public static function sendSecurityHeaders(): void
    {
        if (headers_sent()) {
            return;
        }
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: DENY');
        header('Referrer-Policy: no-referrer');
        header('X-Request-Id: ' . self::requestId());
        header('Cache-Control: public, max-age=60');
        header_remove('X-Powered-By');
    }

    public static function sendCorsHeaders(?string $origin): void
    {
        $allowed = Config::list('CORS_ALLOWED_ORIGINS');
        if ($origin !== null && $origin !== '' && in_array($origin, $allowed, true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Vary: Origin');
            header('Access-Control-Allow-Methods: GET, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, X-Request-Id');
            header('Access-Control-Max-Age: 600');
        }
    }

    public static function json(array $payload, int $status = 200): void
    {
        if (!headers_sent()) {
            http_response_code($status);
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode(
            $payload,
            JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
        );
    }

    public static function success(mixed $data, array $meta = [], int $status = 200): void
    {
        $body = ['success' => true, 'data' => $data];
        if ($meta !== []) {
            $body['meta'] = $meta;
        }
        $body['request_id'] = self::requestId();
        self::json($body, $status);
    }

    public static function error(string $code, string $message, int $status = 400, array $details = []): void
    {
        $error = ['code' => $code, 'message' => $message];
        if ($details !== [] && Config::debug()) {
            $error['details'] = $details;
        }
        self::json(['success' => false, 'error' => $error, 'request_id' => self::requestId()], $status);
    }
}
