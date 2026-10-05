<?php
declare(strict_types=1);

/**
 * Saveers public catalog API entry point.
 *
 * This is the ONLY backend file that belongs inside public_html.
 * Place it at:  public_html/api/index.php
 *
 * The application itself (config, src, migrations, seeds, cron, storage) lives
 * OUTSIDE public_html — by default one level above it, in:  ../saveers_app
 * Adjust APP_PATH below if you install the application elsewhere.
 */

$appPath = getenv('SAVEERS_APP_PATH') ?: dirname(__DIR__) . '/saveers_app';

if (!is_dir($appPath) || !is_file($appPath . '/src/autoload.php')) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => false,
        'error'   => ['code' => 'not_installed', 'message' => 'The service is not configured.'],
    ]);
    exit;
}

require_once $appPath . '/src/autoload.php';

Saveers\Config::load($appPath . '/config/.env');
Saveers\Kernel::handle();
