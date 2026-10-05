<?php
declare(strict_types=1);

/**
 * TEMPORARY staging administrator sign-in.
 * Replaced later by the permanent Saveers account-and-role system.
 */

require __DIR__ . '/../_init.php';

use Saveers\Auth;
use Saveers\Http\Api;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo  = Api::pdo();
    $body = Api::jsonBody();
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';

    $result = Auth::attempt($pdo, $password);

    if (!$result['ok']) {
        // Deliberately generic: the client is never told which part failed.
        $status = $result['code'] === 'rate_limited' ? 429 : 401;
        Api::audit($pdo, 'staging_admin.login_failed', 'auth', null, ['reason' => $result['code']]);
        Api::fail('login_failed', 'Sign-in failed. Check your details and try again later.', $status);
    }

    Api::audit($pdo, 'staging_admin.login', 'auth', null, []);
    Api::ok([
        'authenticated' => true,
        'admin'         => Auth::label(),
        'csrf_token'    => Saveers\Csrf::token(),
        'notice'        => 'Temporary staging administrator session.',
    ]);
});
