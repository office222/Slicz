<?php
declare(strict_types=1);

/**
 * Saveers staging connection test. CLI ONLY.
 *
 *   cd ~/saveers_app && php scripts/test-connection.php
 *
 * Prints nothing secret: no password, no DSN, no hash.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once dirname(__DIR__) . '/config/bootstrap.php';

use Saveers\Auth;
use Saveers\Config;
use Saveers\Database;

$fail = static function (string $msg): never {
    fwrite(STDERR, "FAIL: {$msg}\n");
    exit(1);
};

$missing = saveers_missing_env();
if ($missing !== []) {
    $fail('missing or placeholder environment values: ' . implode(', ', $missing));
}

echo "APP_ENV  : " . Config::get('APP_ENV', '(unset)') . "\n";
echo "DB_HOST  : " . Config::get('DB_HOST', '(unset)') . "\n";
echo "DB_NAME  : " . Config::get('DB_NAME', '(unset)') . "\n";
echo "DB_USER  : " . Config::get('DB_USER', '(unset)') . "\n";
echo "DB_PASS  : (set, never displayed)\n";

try {
    $pdo = Database::pdo();
} catch (Throwable $e) {
    $fail('the database connection failed. Check the credentials in config/.env.');
}

$name = (string) $pdo->query('SELECT DATABASE()')->fetchColumn();
echo "Connected: {$name}\n";

if ($name !== Config::get('DB_NAME')) {
    $fail('connected to an unexpected database.');
}

$tables = (int) $pdo->query(
    'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()'
)->fetchColumn();
echo "Tables   : {$tables}\n";

echo "Admin hash configured: " . (Auth::hashConfigured() ? 'yes' : 'NO — run scripts/make-admin-hash.php') . "\n";
echo "OK\n";
