<?php
declare(strict_types=1);

/** Reports session state and issues the CSRF token. Never reveals the hash. */

require __DIR__ . '/../_init.php';

use Saveers\Auth;
use Saveers\Csrf;
use Saveers\Http\Api;

Api::requireMethod('GET');

Api::guard(static function (): void {
    Auth::startSession();
    $authenticated = Auth::check();
    Api::ok([
        'authenticated'      => $authenticated,
        'admin'              => $authenticated ? Auth::label() : null,
        'csrf_token'         => Csrf::token(),
        'login_configured'   => Auth::hashConfigured(),
        'notice'             => 'Temporary staging administrator gate.',
    ]);
});
