<?php
declare(strict_types=1);

/**
 * Generate ADMIN_PASSWORD_HASH privately on the server. CLI ONLY.
 *
 *   cd ~/saveers_app && php scripts/make-admin-hash.php
 *
 * The password is read from a hidden prompt (never a shell argument, so it
 * cannot land in bash history or the process list) and is never echoed, logged
 * or stored. Only the resulting hash is printed; paste it into config/.env.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

function prompt_hidden(string $label): string
{
    fwrite(STDOUT, $label);
    $usedStty = false;
    if (function_exists('shell_exec') && stripos(PHP_OS_FAMILY, 'win') === false) {
        @shell_exec('stty -echo 2>/dev/null');
        $usedStty = true;
    }
    $value = rtrim((string) fgets(STDIN), "\r\n");
    if ($usedStty) {
        @shell_exec('stty echo 2>/dev/null');
    }
    fwrite(STDOUT, "\n");
    return $value;
}

$a = prompt_hidden('New staging administrator password: ');
$b = prompt_hidden('Repeat password: ');

if ($a === '' || $a !== $b) {
    fwrite(STDERR, "FAIL: the passwords were empty or did not match.\n");
    exit(1);
}
if (strlen($a) < 12) {
    fwrite(STDERR, "FAIL: use at least 12 characters.\n");
    exit(1);
}

$hash = password_hash($a, PASSWORD_DEFAULT);
$a = $b = str_repeat("\0", 64);
unset($a, $b);

echo "\nAdd this single line to saveers_app/config/.env :\n\n";
echo "ADMIN_PASSWORD_HASH={$hash}\n\n";
echo "Never store the plaintext password anywhere on the server.\n";
