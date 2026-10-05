<?php
declare(strict_types=1);

namespace Saveers\Http;

use PDO;
use Saveers\Config;
use Throwable;

/**
 * Simple fixed-window throttle suitable for shared hosting.
 * Counters live in the rate_limits table (no APCu/Redis assumption).
 * Fails open on storage errors so a throttling fault never takes the API down.
 */
final class RateLimiter
{
    public function __construct(private PDO $pdo)
    {
    }

    public function allow(string $identifier): bool
    {
        if (!Config::bool('RATE_LIMIT_ENABLED', true)) {
            return true;
        }

        $limit  = max(1, Config::int('RATE_LIMIT_REQUESTS', 120));
        $window = max(1, Config::int('RATE_LIMIT_WINDOW_SECONDS', 60));
        $bucket = substr(hash('sha256', $identifier), 0, 64);
        $start  = gmdate('Y-m-d H:i:s', (int) (floor(time() / $window) * $window));

        try {
            $stmt = $this->pdo->prepare(
                'INSERT INTO rate_limits (bucket_key, window_start, hits)
                 VALUES (:k, :w, 1)
                 ON DUPLICATE KEY UPDATE hits = hits + 1'
            );
            $stmt->execute([':k' => $bucket, ':w' => $start]);

            $check = $this->pdo->prepare('SELECT hits FROM rate_limits WHERE bucket_key = :k AND window_start = :w');
            $check->execute([':k' => $bucket, ':w' => $start]);
            $hits = (int) $check->fetchColumn();

            // opportunistic cleanup
            if ($hits % 50 === 0) {
                $this->pdo->prepare('DELETE FROM rate_limits WHERE window_start < (UTC_TIMESTAMP() - INTERVAL 1 DAY)')->execute();
            }

            return $hits <= $limit;
        } catch (Throwable) {
            return true;
        }
    }

    public static function clientIdentifier(): string
    {
        $ip = $_SERVER['HTTP_CF_CONNECTING_IP']
            ?? $_SERVER['HTTP_X_FORWARDED_FOR']
            ?? $_SERVER['REMOTE_ADDR']
            ?? 'unknown';
        if (is_string($ip) && str_contains($ip, ',')) {
            $ip = trim(explode(',', $ip)[0]);
        }
        $path = (string) ($_SERVER['SCRIPT_NAME'] ?? 'api');
        return $ip . '|' . $path;
    }
}
