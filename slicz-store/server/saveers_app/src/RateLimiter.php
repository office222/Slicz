<?php
declare(strict_types=1);

namespace Saveers;

use PDO;
use Throwable;

/**
 * Fixed-window throttle for the protected staging endpoints.
 *
 * Unlike the public catalog throttle (Saveers\Http\RateLimiter) this one FAILS
 * CLOSED: if the counter cannot be stored we refuse the request rather than
 * leaving login or claim submission unthrottled.
 */
final class RateLimiter
{
    /** @return bool true when the caller is still inside the allowance */
    public static function hit(PDO $pdo, string $key, int $limit, int $windowSeconds): bool
    {
        $limit  = max(1, $limit);
        $window = max(1, $windowSeconds);
        $bucket = substr(hash('sha256', $key), 0, 64);
        $start  = gmdate('Y-m-d H:i:s', (int) (floor(time() / $window) * $window));

        try {
            $pdo->prepare(
                'INSERT INTO rate_limits (bucket_key, window_start, hits)
                 VALUES (:k, :w, 1)
                 ON DUPLICATE KEY UPDATE hits = hits + 1'
            )->execute([':k' => $bucket, ':w' => $start]);

            $stmt = $pdo->prepare('SELECT hits FROM rate_limits WHERE bucket_key = :k AND window_start = :w');
            $stmt->execute([':k' => $bucket, ':w' => $start]);
            $hits = (int) $stmt->fetchColumn();

            if ($hits % 100 === 0) {
                $pdo->prepare('DELETE FROM rate_limits WHERE window_start < (UTC_TIMESTAMP() - INTERVAL 1 DAY)')->execute();
            }

            return $hits <= $limit;
        } catch (Throwable) {
            return false; // fail closed
        }
    }

    public static function clientIdentifier(string $scope): string
    {
        return $scope . ':' . (string) ($_SERVER['REMOTE_ADDR'] ?? 'cli');
    }
}
