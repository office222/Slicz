<?php
declare(strict_types=1);

/**
 * Staging API initialiser. Included by every endpoint; never requested directly
 * (the .htaccess denies files beginning with an underscore).
 *
 * Locating the private application directory, in order:
 *   1. SAVEERS_APP_PATH environment variable (SetEnv in .htaccess, or cPanel)
 *   2. app-path.php next to this file, returning an absolute path string
 *   3. <document root parent>/saveers_app   (the documented default)
 *
 * The cPanel account name is therefore never hardcoded.
 */

if (!defined('SAVEERS_STAGING')) {
    define('SAVEERS_STAGING', true);
}

$candidates = [];
$envPath = getenv('SAVEERS_APP_PATH');
if (is_string($envPath) && $envPath !== '') {
    $candidates[] = rtrim($envPath, '/');
}
if (is_file(__DIR__ . '/app-path.php')) {
    $configured = require __DIR__ . '/app-path.php';
    if (is_string($configured) && $configured !== '') {
        $candidates[] = rtrim($configured, '/');
    }
}
$docRoot = rtrim((string) ($_SERVER['DOCUMENT_ROOT'] ?? ''), '/');
if ($docRoot !== '') {
    $candidates[] = dirname($docRoot) . '/saveers_app';
}
$candidates[] = dirname(__DIR__, 4) . '/saveers_app';

$appPath = null;
foreach ($candidates as $c) {
    if (is_file($c . '/config/bootstrap.php')) {
        $appPath = $c;
        break;
    }
}

if ($appPath === null) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['success' => false, 'error' => ['code' => 'not_installed', 'message' => 'The service is not configured.']]);
    exit;
}

require_once $appPath . '/config/bootstrap.php';

Saveers\Http\Api::begin();
