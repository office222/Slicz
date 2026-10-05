<?php
declare(strict_types=1);

require __DIR__ . '/../_init.php';

use Saveers\Auth;
use Saveers\Csrf;
use Saveers\Http\Api;

Api::requireMethod('POST');

Api::guard(static function (): void {
    Auth::startSession();
    if (Auth::check() && !Csrf::validate(Csrf::fromRequest())) {
        Api::fail('csrf_invalid', 'The request could not be verified. Reload and try again.', 403);
    }
    Auth::logout();
    Api::ok(['authenticated' => false]);
});
