<?php
declare(strict_types=1);

/**
 * Saveers staging application bootstrap.
 *
 * Included by every public endpoint and by the CLI scripts. It performs no
 * output of its own. The real .env lives next to this file and is never
 * readable from the web because saveers_app/ sits OUTSIDE public_html.
 */

if (defined('SAVEERS_BOOTSTRAPPED')) {
    return;
}
define('SAVEERS_BOOTSTRAPPED', true);

define('SAVEERS_APP_ROOT', dirname(__DIR__));

require_once SAVEERS_APP_ROOT . '/src/autoload.php';

Saveers\Config::load(SAVEERS_APP_ROOT . '/config/.env');

ini_set('display_errors', Saveers\Config::debug() ? '1' : '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);
date_default_timezone_set('UTC');

/**
 * Environment variables that MUST be present before anything touches the
 * database. Missing values fail safely rather than falling back to defaults.
 *
 * @return string[] list of missing keys
 */
function saveers_missing_env(array $required = ['APP_ENV', 'DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']): array
{
    $missing = [];
    foreach ($required as $key) {
        $value = Saveers\Config::get($key);
        if ($value === null || $value === '' || str_starts_with($value, 'ENTER_PRIVATELY')
            || str_starts_with($value, 'GENERATE_PRIVATELY') || str_starts_with($value, 'YOUR-')) {
            $missing[] = $key;
        }
    }
    return $missing;
}
