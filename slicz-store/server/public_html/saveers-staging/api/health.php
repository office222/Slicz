<?php
declare(strict_types=1);

/** Public liveness probe. Reveals no credentials, paths or schema details. */

require __DIR__ . '/_init.php';

use Saveers\Config;
use Saveers\Database;
use Saveers\Http\Api;

Api::requireMethod('GET', 'HEAD');

Api::guard(static function (): void {
    $configured = saveers_missing_env() === [];
    $db = false;
    if ($configured) {
        $db = Database::healthy();
    }
    Api::ok([
        'service'    => 'saveers-staging-api',
        'env'        => Config::get('APP_ENV', 'unknown'),
        'configured' => $configured,
        'database'   => $db ? 'ok' : 'unavailable',
        'time'       => gmdate('c'),
    ], [], $configured && $db ? 200 : 503);
});
