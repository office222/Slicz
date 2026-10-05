<?php
declare(strict_types=1);

namespace Saveers;

/**
 * Double-submit CSRF protection bound to the PHP session.
 *
 * The token is issued by /api/auth/session.php and /api/auth/login.php and must
 * be echoed back in the X-CSRF-Token header on every state-changing request.
 */
final class Csrf
{
    public const HEADER = 'X-CSRF-Token';

    public static function token(): string
    {
        if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['csrf_token'];
    }

    public static function rotate(): string
    {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        return $_SESSION['csrf_token'];
    }

    /** Constant-time comparison; absent tokens always fail. */
    public static function validate(?string $supplied): bool
    {
        $expected = $_SESSION['csrf_token'] ?? null;
        if (!is_string($expected) || $expected === '' || !is_string($supplied) || $supplied === '') {
            return false;
        }
        return hash_equals($expected, $supplied);
    }

    public static function fromRequest(): ?string
    {
        $headers = [
            'HTTP_X_CSRF_TOKEN',
            'HTTP_X_CSRFTOKEN',
        ];
        foreach ($headers as $h) {
            if (!empty($_SERVER[$h]) && is_string($_SERVER[$h])) {
                return $_SERVER[$h];
            }
        }
        return null;
    }
}
