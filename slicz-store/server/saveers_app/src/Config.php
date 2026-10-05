<?php
declare(strict_types=1);

namespace Saveers;

/**
 * Central configuration loader.
 * Reads config/.env (key=value, # comments) once and exposes typed getters.
 * Values are never echoed back to clients.
 */
final class Config
{
    /** @var array<string,string> */
    private static array $values = [];
    private static bool $loaded = false;

    public static function load(?string $envPath = null): void
    {
        if (self::$loaded) {
            return;
        }
        $envPath ??= dirname(__DIR__) . '/config/.env';
        if (is_file($envPath) && is_readable($envPath)) {
            foreach (file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
                $line = trim($line);
                if ($line === '' || str_starts_with($line, '#')) {
                    continue;
                }
                $pos = strpos($line, '=');
                if ($pos === false) {
                    continue;
                }
                $key = trim(substr($line, 0, $pos));
                $val = trim(substr($line, $pos + 1));
                // strip inline comment and surrounding quotes
                if (($hash = strpos($val, ' #')) !== false) {
                    $val = rtrim(substr($val, 0, $hash));
                }
                $val = trim($val, "\"'");
                self::$values[$key] = $val;
            }
        }
        self::$loaded = true;
    }

    public static function get(string $key, ?string $default = null): ?string
    {
        self::load();
        $v = self::$values[$key] ?? getenv($key);
        if ($v === false || $v === null || $v === '') {
            return $default;
        }
        return (string) $v;
    }

    public static function bool(string $key, bool $default = false): bool
    {
        $v = self::get($key);
        if ($v === null) {
            return $default;
        }
        return in_array(strtolower($v), ['1', 'true', 'yes', 'on'], true);
    }

    public static function int(string $key, int $default = 0): int
    {
        $v = self::get($key);
        return $v === null ? $default : (int) $v;
    }

    /** @return string[] */
    public static function list(string $key): array
    {
        $v = self::get($key, '');
        if ($v === null || $v === '') {
            return [];
        }
        return array_values(array_filter(array_map('trim', explode(',', $v))));
    }

    public static function isProduction(): bool
    {
        return self::get('APP_ENV', 'production') === 'production';
    }

    public static function debug(): bool
    {
        return self::bool('APP_DEBUG', false) && !self::isProduction();
    }

    /** For tests only. */
    public static function setForTesting(array $values): void
    {
        self::$values = $values + self::$values;
        self::$loaded = true;
    }
}
