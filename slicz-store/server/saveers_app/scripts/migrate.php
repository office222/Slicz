<?php
declare(strict_types=1);

/**
 * Saveers idempotent migration runner. CLI ONLY.
 *
 *   cd ~/saveers_app && php scripts/migrate.php --status
 *   cd ~/saveers_app && php scripts/migrate.php --run
 *
 * Applied files are recorded in schema_migrations and are never re-applied.
 *
 * REFUSES TO RUN when:
 *   - required environment values are missing or still placeholders
 *   - the database connection fails
 *   - the connected database is not DB_NAME (guards against pointing at the
 *     existing SuperCool/hosted database by mistake)
 *   - APP_ENV is not 'staging'  (override consciously with --allow-env=NAME)
 *
 * Migration files containing destructive statements (DROP DATABASE/TABLE/
 * COLUMN, TRUNCATE) are refused: destructive changes are applied by hand only.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once dirname(__DIR__) . '/config/bootstrap.php';

use Saveers\Config;
use Saveers\Database;

$argvOpts = $argv ?? [];
$has = static fn(string $flag): bool => in_array($flag, $argvOpts, true);
$allowedEnv = 'staging';
foreach ($argvOpts as $a) {
    if (str_starts_with($a, '--allow-env=')) {
        $allowedEnv = substr($a, 12);
    }
}

$fail = static function (string $msg): never {
    fwrite(STDERR, "REFUSED: {$msg}\n");
    exit(1);
};

// ---- Guard 1: configuration -------------------------------------------------
$missing = saveers_missing_env();
if ($missing !== []) {
    $fail('the environment is incomplete (' . implode(', ', $missing) . '). Create config/.env first.');
}

// ---- Guard 2: environment must be staging ----------------------------------
$env = strtolower((string) Config::get('APP_ENV', ''));
if ($env !== strtolower($allowedEnv)) {
    $fail("APP_ENV is '{$env}'. This runner only applies migrations to '{$allowedEnv}'.");
}
if ($env === 'production') {
    $fail('production migrations are never applied automatically.');
}

// ---- Guard 3: connection ----------------------------------------------------
try {
    $pdo = Database::pdo();
} catch (Throwable $e) {
    $fail('the database connection failed. Check config/.env credentials.');
}

// ---- Guard 4: correct database ---------------------------------------------
$connected = (string) $pdo->query('SELECT DATABASE()')->fetchColumn();
$expected  = (string) Config::get('DB_NAME', '');
if ($connected !== $expected) {
    $fail("connected to '{$connected}' but DB_NAME is '{$expected}'.");
}
$host = strtolower((string) Config::get('DB_HOST', ''));
foreach (['supabase', 'supercool', 'databasepad', 'pooler.'] as $needle) {
    if (str_contains($host, $needle) || str_contains(strtolower($connected), $needle)) {
        $fail('this looks like the existing hosted (SuperCool) database. Migrations are only for saveers_discount.');
    }
}

// ---- Migration ledger -------------------------------------------------------
$pdo->exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (
        id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        filename    VARCHAR(191) NOT NULL,
        checksum    CHAR(64)     NOT NULL,
        applied_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
        applied_by  VARCHAR(120) NULL,
        statements  INT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (id),
        UNIQUE KEY uq_schema_migration (filename)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
);

$applied = [];
foreach ($pdo->query('SELECT filename, checksum, applied_at FROM schema_migrations')->fetchAll() as $row) {
    $applied[$row['filename']] = $row;
}

$dir = dirname(__DIR__) . '/migrations';
$files = glob($dir . '/*.sql') ?: [];
sort($files);

$destructive = '/\b(DROP\s+(DATABASE|SCHEMA|TABLE|COLUMN|INDEX)|TRUNCATE\s+TABLE)\b/i';

echo "Database : {$connected}\n";
echo "Env      : {$env}\n";
echo "Migrations directory: {$dir}\n\n";

$pending = [];
foreach ($files as $file) {
    $name = basename($file);
    $sql  = (string) file_get_contents($file);
    $sum  = hash('sha256', $sql);

    if (isset($applied[$name])) {
        $state = $applied[$name]['checksum'] === $sum ? 'applied' : 'APPLIED (file changed since!)';
        printf("  %-32s %s  %s\n", $name, $state, $applied[$name]['applied_at']);
        continue;
    }
    printf("  %-32s pending\n", $name);
    $pending[$name] = [$file, $sql, $sum];
}

if (!$has('--run')) {
    echo "\n" . count($pending) . " pending. Re-run with --run to apply.\n";
    exit(0);
}
if ($pending === []) {
    echo "\nNothing to apply.\n";
    exit(0);
}

foreach ($pending as $name => [$file, $sql, $sum]) {
    if (preg_match($destructive, $sql) === 1) {
        $fail("{$name} contains a destructive statement. Apply destructive changes manually after taking a backup.");
    }
}

echo "\nApplying...\n";
foreach ($pending as $name => [$file, $sql, $sum]) {
    $statements = array_values(array_filter(array_map('trim', preg_split('/;\s*\n/', $sql) ?: []), static function (string $s): bool {
        if ($s === '') {
            return false;
        }
        foreach (explode("\n", $s) as $line) {
            $line = trim($line);
            if ($line !== '' && !str_starts_with($line, '--')) {
                return true;
            }
        }
        return false;
    }));

    $count = 0;
    try {
        foreach ($statements as $stmt) {
            $pdo->exec(rtrim($stmt, ";\n "));
            $count++;
        }
    } catch (Throwable $e) {
        fwrite(STDERR, "\nFAILED in {$name} at statement " . ($count + 1) . ": " . $e->getMessage() . "\n");
        fwrite(STDERR, "The file was NOT recorded as applied. Fix the cause and re-run.\n");
        fwrite(STDERR, "Rollback guidance: see server/INSTALL-CPANEL.md (restore the pre-migration dump).\n");
        exit(1);
    }

    $pdo->prepare('INSERT INTO schema_migrations (filename, checksum, applied_by, statements) VALUES (:f, :c, :b, :s)')
        ->execute([':f' => $name, ':c' => $sum, ':b' => 'cli:' . (get_current_user() ?: 'unknown'), ':s' => $count]);

    printf("  %-32s applied (%d statements)\n", $name, $count);
}

echo "\nDone.\n";
