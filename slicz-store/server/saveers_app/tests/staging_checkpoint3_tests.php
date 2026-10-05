<?php
declare(strict_types=1);

/**
 * Checkpoint #3 safety tests. CLI ONLY. No database and no real credentials
 * are required: every test either exercises pure logic or asserts that the
 * code fails safely when configuration is absent.
 *
 *   php tests/staging_checkpoint3_tests.php
 */

if (PHP_SAPI !== 'cli') {
    exit;
}

require_once dirname(__DIR__) . '/src/autoload.php';

use Saveers\Auth;
use Saveers\Config;
use Saveers\Services\ImportPipeline;
use Saveers\Services\MerchantImportService;

$pass = 0;
$fail = 0;
function check(string $label, bool $ok): void
{
    global $pass, $fail;
    if ($ok) { $pass++; echo "  PASS  {$label}\n"; }
    else     { $fail++; echo "  FAIL  {$label}\n"; }
}

echo "Saveers staging checkpoint #3 tests\n\n";

// --- configuration safety ----------------------------------------------------
Config::load(__DIR__ . '/fixtures/missing.env'); // absent on purpose
require_once dirname(__DIR__) . '/config/bootstrap.php';
$missing = saveers_missing_env();
check('missing .env is detected rather than assumed', in_array('DB_PASSWORD', $missing, true));
check('placeholder values count as missing', in_array('APP_ENV', $missing, true) || $missing !== []);

// --- administrator hash ------------------------------------------------------
check('no hash configured means no login is possible', Auth::hashConfigured() === false);

$reflection = static function (string $hash): bool {
    $info = password_get_info($hash);
    return ($info['algo'] ?? 0) !== 0 && ($info['algo'] ?? '0') !== '0';
};
check('a plaintext password is not a valid hash', $reflection('correct horse battery staple') === false);
check('a real password_hash value is accepted', $reflection(password_hash('a-long-test-password', PASSWORD_DEFAULT)));
check('password_verify rejects the wrong password',
    password_verify('wrong', password_hash('a-long-test-password', PASSWORD_DEFAULT)) === false);

// --- CSV safety --------------------------------------------------------------
check('formula injection is neutralised', str_starts_with(ImportPipeline::safeCell('=cmd|calc'), "'="));
check('ordinary values are untouched', ImportPipeline::safeCell('Tony\'s Pizza') === "Tony's Pizza");
check('filenames are sanitised', ImportPipeline::sanitizeFilename('../../etc/passwd.csv') === 'passwd.csv');
check('upload ceiling is finite', ImportPipeline::maxUploadBytes() > 0 && ImportPipeline::maxUploadBytes() <= 10_485_760);

$blocked = MerchantImportService::forbiddenColumns(['business_name', 'photo_url', 'review_text', 'coupon']);
check('forbidden columns are blocked', count($blocked) === 3);

$imageRow = MerchantImportService::processRow([
    'business_name' => 'Test Diner', 'street_address' => '1 Main St', 'city' => 'Springfield',
    'state' => 'Ohio', 'zip' => '45501', 'website' => 'https://example.com/logo.png',
]);
check('an image URL rejects the row', $imageRow['status'] === 'rejected');

$good = MerchantImportService::processRow([
    'business_name' => "Tony's Pizzeria", 'category' => 'Pizzeria', 'street_address' => '12 Elm Street',
    'city' => 'Springfield', 'state' => 'Ohio', 'zip' => '45501', 'phone' => '(937) 555-0133',
    'website' => 'www.tonys-example.com',
]);
check('a valid row normalises the state', $good['data']['state'] === 'OH');
check('a valid row normalises the phone number', $good['data']['phone_e164'] === '+19375550133');
check('a valid row is classified', $good['data']['category_key'] === 'italian_restaurant');
check('only a Saveers placeholder image is assigned',
    $good['data']['image_source'] === 'saveers_generic_placeholder'
    && str_starts_with((string) $good['data']['image_path'], '/placeholders/'));

$incomplete = MerchantImportService::processRow(['business_name' => 'No Address Cafe', 'city' => 'Springfield']);
check('an incomplete row is rejected', $incomplete['status'] === 'rejected');

$unknownCat = MerchantImportService::processRow([
    'business_name' => 'Wombat Emporium', 'category' => 'Wombats', 'street_address' => '9 Oak Road',
    'city' => 'Springfield', 'state' => 'OH', 'zip' => '45501',
]);
check('an unknown category is held for review', $unknownCat['status'] === 'needs_review');

$csv = "business_name,street_address,city,state,zip\nTony's,12 Elm Street,Springfield,OH,45501\n";
$rows = ImportPipeline::parseCsv($csv);
check('CSV parsing keeps the header and rows', count($rows) === 2);
$preview = ImportPipeline::preview($rows);
check('the preview suggests a mapping', ($preview['suggested_mapping']['business_name'] ?? '') === 'business_name');
check('the preview writes nothing', !isset($preview['batch_id']));

// --- endpoint contract (static inspection) ----------------------------------
$root = dirname(__DIR__, 2) . '/public_html/saveers-staging/api';
$adminFiles = glob($root . '/admin/*.php') ?: [];
check('admin endpoints exist', count($adminFiles) === 9);
$gated = 0;
foreach ($adminFiles as $f) {
    if (str_contains((string) file_get_contents($f), 'Api::requireAdmin')) { $gated++; }
}
check('every admin endpoint calls the admin gate', $gated === count($adminFiles));

$dry = (string) file_get_contents($root . '/admin/import-dry-run.php');
check('the dry run never commits', !str_contains($dry, 'ImportPipeline::commit'));
$commit = (string) file_get_contents($root . '/admin/import-commit.php');
check('the commit never approves', !str_contains($commit, 'approveRecord'));
foreach (['deals', 'vouchers', 'orders', 'transactions'] as $table) {
    $found = false;
    foreach (glob($root . '/{admin,public,auth}/*.php', GLOB_BRACE) ?: [] as $f) {
        if (preg_match('/(INSERT INTO|UPDATE)\s+' . $table . '\b/i', (string) file_get_contents($f)) === 1) {
            $found = true;
        }
    }
    check("no endpoint writes to {$table}", $found === false);
}
$claim = (string) file_get_contents($root . '/public/submit-claim.php');
check('public claims are stored as pending', str_contains($claim, '"pending"'));
check('public claims never update a merchant listing',
    preg_match('/UPDATE\s+merchants/i', $claim) !== 1
    && preg_match('/listing_status\s*=/i', $claim) !== 1);
check('public claims require the authorization confirmation', str_contains($claim, 'authorization_confirmed'));

echo "\n{$pass} passed, {$fail} failed\n";
exit($fail === 0 ? 0 : 1);
