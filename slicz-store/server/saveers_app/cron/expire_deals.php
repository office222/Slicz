<?php
declare(strict_types=1);

/**
 * Housekeeping cron (CLI only). Not scheduled or enabled in this step.
 * Run manually first:  php /home/USER/saveers_app/cron/expire_deals.php --dry-run
 *
 * Marks scheduled deals active when their start time arrives and marks active
 * deals expired once their end time has passed. Touches no payment records.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("CLI only\n");
}

require_once __DIR__ . '/../src/autoload.php';

use Saveers\Config;
use Saveers\Database;

Config::load(__DIR__ . '/../config/.env');

$dryRun = in_array('--dry-run', $argv ?? [], true);
$pdo = Database::pdo();

$activate = "UPDATE deals SET status = 'active'
             WHERE status = 'scheduled' AND deleted_at IS NULL
               AND starts_at IS NOT NULL AND starts_at <= UTC_TIMESTAMP()
               AND (ends_at IS NULL OR ends_at > UTC_TIMESTAMP())";

$expire   = "UPDATE deals SET status = 'expired'
             WHERE status IN ('active','paused') AND deleted_at IS NULL
               AND ends_at IS NOT NULL AND ends_at < UTC_TIMESTAMP()";

$expireVouchers = "UPDATE vouchers SET status = 'expired'
                   WHERE status = 'issued' AND expires_at IS NOT NULL
                     AND expires_at < UTC_TIMESTAMP()";

foreach (['activate' => $activate, 'expire' => $expire, 'expire_vouchers' => $expireVouchers] as $label => $sql) {
    if ($dryRun) {
        $count = $pdo->query('SELECT COUNT(*) FROM (' . preg_replace('/^UPDATE (\w+) SET .*?WHERE/s', 'SELECT id FROM $1 WHERE', $sql) . ') x')->fetchColumn();
        printf("[dry-run] %-16s would affect %d rows\n", $label, (int) $count);
        continue;
    }
    $stmt = $pdo->prepare($sql);
    $stmt->execute();
    printf("%-16s affected %d rows\n", $label, $stmt->rowCount());
}
