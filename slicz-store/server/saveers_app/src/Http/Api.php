<?php
declare(strict_types=1);

namespace Saveers\Http;

use PDO;
use Saveers\Auth;
use Saveers\Config;
use Saveers\Csrf;
use Saveers\Database;
use Saveers\RateLimiter;
use Saveers\Support\Logger;
use Throwable;

/**
 * Shared request/response helpers for the protected staging endpoints.
 *
 * Every helper fails closed and every error message is generic: no paths, SQL,
 * credentials or stack traces ever reach the client.
 */
final class Api
{
    public static function begin(): void
    {
        Response::sendSecurityHeaders();
        if (!headers_sent()) {
            header('Cache-Control: no-store, private');
        }
        self::cors();
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
            http_response_code(204);
            exit;
        }
    }

    private static function cors(): void
    {
        $origin  = $_SERVER['HTTP_ORIGIN'] ?? null;
        $allowed = Config::list('CORS_ALLOWED_ORIGINS');
        if (is_string($origin) && $origin !== '' && in_array($origin, $allowed, true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Access-Control-Allow-Credentials: true');
            header('Vary: Origin');
            header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, ' . Csrf::HEADER);
            header('Access-Control-Max-Age: 600');
        }
    }

    public static function requireMethod(string ...$methods): void
    {
        $m = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        if (!in_array($m, $methods, true)) {
            self::fail('method_not_allowed', 'This endpoint does not accept that request method.', 405);
        }
    }

    /** @return array<string,mixed> */
    public static function jsonBody(): array
    {
        $raw = file_get_contents('php://input');
        if (!is_string($raw) || $raw === '') {
            return [];
        }
        if (strlen($raw) > 1_000_000) {
            self::fail('payload_too_large', 'The request body is too large.', 413);
        }
        $data = json_decode($raw, true);
        return is_array($data) ? $data : [];
    }

    public static function ok(mixed $data, array $meta = [], int $status = 200): never
    {
        Response::success($data, $meta, $status);
        exit;
    }

    public static function fail(string $code, string $message, int $status = 400): never
    {
        Response::error($code, $message, $status);
        exit;
    }

    public static function pdo(): PDO
    {
        $missing = saveers_missing_env();
        if ($missing !== []) {
            Logger::error('Staging API called with incomplete configuration', ['missing_count' => count($missing)]);
            self::fail('not_configured', 'The service is not configured.', 503);
        }
        try {
            return Database::pdo();
        } catch (Throwable $e) {
            Logger::error('Staging API database connection failed', ['exception' => get_class($e)]);
            self::fail('unavailable', 'The service is temporarily unavailable.', 503);
        }
    }

    /**
     * Gate for every /api/admin/ endpoint. Fails closed.
     * State-changing methods additionally require a valid CSRF token.
     */
    public static function requireAdmin(PDO $pdo): void
    {
        if (!Auth::check()) {
            self::fail('unauthorized', 'Administrator sign-in is required.', 401);
        }
        $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        if ($method !== 'GET' && $method !== 'HEAD' && !Csrf::validate(Csrf::fromRequest())) {
            self::fail('csrf_invalid', 'The request could not be verified. Reload and try again.', 403);
        }
        $ok = RateLimiter::hit(
            $pdo,
            RateLimiter::clientIdentifier('admin'),
            Config::int('RATE_LIMIT_REQUESTS', 120),
            Config::int('RATE_LIMIT_WINDOW_SECONDS', 60)
        );
        if (!$ok) {
            self::fail('rate_limited', 'Too many requests. Please try again shortly.', 429);
        }
    }

    public static function throttlePublic(PDO $pdo, string $scope, int $limit, int $window): void
    {
        if (!RateLimiter::hit($pdo, RateLimiter::clientIdentifier($scope), $limit, $window)) {
            self::fail('rate_limited', 'Too many requests. Please try again later.', 429);
        }
    }

    /** Append an audit row. Never throws into the response path. */
    public static function audit(PDO $pdo, string $action, ?string $entityType, ?int $entityId, array $metadata = []): void
    {
        try {
            $stmt = $pdo->prepare(
                'INSERT INTO audit_log (request_id, actor_user_id, actor_role, action, entity_type, entity_id, ip_address, user_agent, metadata)
                 VALUES (:rid, NULL, :role, :action, :etype, :eid, NULL, :ua, :meta)'
            );
            $stmt->execute([
                ':rid'    => substr(Response::requestId(), 0, 32),
                ':role'   => 'staging_admin',
                ':action' => $action,
                ':etype'  => $entityType,
                ':eid'    => $entityId,
                ':ua'     => substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
                ':meta'   => json_encode($metadata, JSON_UNESCAPED_SLASHES),
            ]);
        } catch (Throwable $e) {
            Logger::warning('Audit write failed', ['exception' => get_class($e), 'action' => $action]);
        }
    }

    /** Wrap a handler so unexpected failures never leak internals. */
    public static function guard(callable $handler): void
    {
        try {
            $handler();
        } catch (Throwable $e) {
            Logger::error('Unhandled staging API error', ['exception' => get_class($e)]);
            self::fail('server_error', 'The service is temporarily unavailable. Please try again.', 500);
        }
    }

    public static function uuid(): string
    {
        $b = random_bytes(16);
        $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
        $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
    }
}
