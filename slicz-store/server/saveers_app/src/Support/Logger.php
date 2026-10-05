<?php
declare(strict_types=1);

namespace Saveers\Support;

use Saveers\Config;

/**
 * Audit-ready structured file logger.
 * Never logs credentials, tokens, payment identifiers or customer PII.
 */
final class Logger
{
    private const LEVELS = ['debug' => 10, 'info' => 20, 'warning' => 30, 'error' => 40];

    public static function log(string $level, string $message, array $context = []): void
    {
        $min = self::LEVELS[strtolower(Config::get('LOG_LEVEL', 'warning') ?? 'warning')] ?? 30;
        if ((self::LEVELS[$level] ?? 40) < $min) {
            return;
        }

        $path = Config::get('LOG_PATH', dirname(__DIR__, 2) . '/storage/logs/api.log');
        if ($path === null) {
            return;
        }
        if (!str_starts_with($path, '/')) {
            $path = dirname(__DIR__, 2) . '/' . ltrim($path, './');
        }
        $dir = dirname($path);
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }

        $entry = json_encode([
            'ts'         => gmdate('c'),
            'level'      => $level,
            'message'    => $message,
            'request_id' => \Saveers\Http\Response::requestId(),
            'method'     => $_SERVER['REQUEST_METHOD'] ?? 'cli',
            'path'       => $_SERVER['REQUEST_URI'] ?? '',
            'context'    => self::scrub($context),
        ], JSON_UNESCAPED_SLASHES);

        @file_put_contents($path, $entry . PHP_EOL, FILE_APPEND | LOCK_EX);
    }

    public static function warning(string $m, array $c = []): void { self::log('warning', $m, $c); }
    public static function error(string $m, array $c = []): void   { self::log('error', $m, $c); }
    public static function info(string $m, array $c = []): void    { self::log('info', $m, $c); }

    private static function scrub(array $context): array
    {
        $blocked = ['password', 'pass', 'token', 'secret', 'key', 'authorization', 'card', 'email', 'phone'];
        $out = [];
        foreach ($context as $k => $v) {
            $lk = strtolower((string) $k);
            foreach ($blocked as $b) {
                if (str_contains($lk, $b)) {
                    $out[$k] = '[redacted]';
                    continue 2;
                }
            }
            $out[$k] = is_scalar($v) ? $v : '[object]';
        }
        return $out;
    }
}
