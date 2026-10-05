<?php
declare(strict_types=1);

namespace Saveers;

use PDO;
use Saveers\Support\Logger;

/**
 * TEMPORARY STAGING ADMINISTRATOR AUTHENTICATION.
 *
 * This is a single-account, server-validated gate for the staging import tools
 * only. It exists so that no /api/admin/ endpoint can ever be reached from the
 * browser-side administrator toggle alone.
 *
 * REPLACE ME: the permanent Saveers account-and-role system (users +
 * user_roles, per-user credentials, territory scoping) supersedes this class.
 * Nothing here should survive into production.
 *
 * Rules enforced:
 *   - only a bcrypt/argon hash from the private .env is ever compared
 *   - a plaintext ADMIN_PASSWORD_HASH value is refused outright
 *   - session id regenerated on successful login
 *   - secure, HttpOnly, SameSite=Strict cookie
 *   - failed logins are rate limited per client
 *   - login errors are generic
 */
final class Auth
{
    public const SESSION_KEY = 'saveers_stage_admin_authenticated';
    private const IDLE_TIMEOUT = 3600;      // 1 hour without activity
    private const ABSOLUTE_TIMEOUT = 43200; // 12 hours maximum

    public static function startSession(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        $name = Config::get('SESSION_COOKIE_NAME', 'saveers_stage_admin') ?? 'saveers_stage_admin';
        session_name($name);
        session_set_cookie_params([
            'lifetime' => 0,
            'path'     => '/',
            'domain'   => '',
            'secure'   => self::httpsLikely(),
            'httponly' => true,
            'samesite' => 'Strict',
        ]);
        session_start();
    }

    private static function httpsLikely(): bool
    {
        if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
            return true;
        }
        if (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https') {
            return true;
        }
        return str_starts_with((string) Config::get('APP_URL', 'https://'), 'https://');
    }

    /**
     * A configured hash must look like a PHP password_hash() output.
     * Anything else (including a plaintext password) is rejected.
     */
    public static function hashConfigured(): bool
    {
        $hash = (string) Config::get('ADMIN_PASSWORD_HASH', '');
        if ($hash === '' || str_starts_with($hash, 'GENERATE_PRIVATELY')) {
            return false;
        }
        $info = password_get_info($hash);
        return ($info['algo'] ?? null) !== null && ($info['algo'] !== 0 && $info['algo'] !== '0');
    }

    public static function clientKey(): string
    {
        $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'cli');
        return 'login:' . hash('sha256', $ip);
    }

    /**
     * @return array{ok:bool,code:string}
     */
    public static function attempt(PDO $pdo, string $password): array
    {
        self::startSession();

        if (!self::hashConfigured()) {
            Logger::error('Staging admin login attempted without a valid ADMIN_PASSWORD_HASH');
            return ['ok' => false, 'code' => 'not_configured'];
        }

        $attempts = max(1, Config::int('LOGIN_RATE_LIMIT_ATTEMPTS', 5));
        $window   = max(60, Config::int('LOGIN_RATE_LIMIT_WINDOW_SECONDS', 900));
        if (!RateLimiter::hit($pdo, self::clientKey(), $attempts, $window)) {
            Logger::warning('Staging admin login rate limited');
            return ['ok' => false, 'code' => 'rate_limited'];
        }

        if ($password === '' || !password_verify($password, (string) Config::get('ADMIN_PASSWORD_HASH', ''))) {
            Logger::warning('Staging admin login failed');
            return ['ok' => false, 'code' => 'invalid'];
        }

        session_regenerate_id(true);
        $_SESSION[self::SESSION_KEY] = true;
        $_SESSION['login_at']        = time();
        $_SESSION['last_seen']       = time();
        $_SESSION['admin_label']     = 'staging_admin';
        Csrf::rotate();

        return ['ok' => true, 'code' => 'ok'];
    }

    public static function check(): bool
    {
        self::startSession();
        if (empty($_SESSION[self::SESSION_KEY])) {
            return false;
        }
        $now   = time();
        $login = (int) ($_SESSION['login_at'] ?? 0);
        $seen  = (int) ($_SESSION['last_seen'] ?? 0);
        if ($now - $seen > self::IDLE_TIMEOUT || $now - $login > self::ABSOLUTE_TIMEOUT) {
            self::logout();
            return false;
        }
        $_SESSION['last_seen'] = $now;
        return true;
    }

    /** The administrator identity is decided here, never by the browser. */
    public static function label(): string
    {
        return (string) ($_SESSION['admin_label'] ?? 'staging_admin');
    }

    public static function logout(): void
    {
        self::startSession();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', [
                'expires'  => time() - 42000,
                'path'     => $p['path'],
                'domain'   => $p['domain'],
                'secure'   => $p['secure'],
                'httponly' => $p['httponly'],
                'samesite' => 'Strict',
            ]);
        }
        session_destroy();
    }
}
