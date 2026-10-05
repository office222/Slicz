<?php
declare(strict_types=1);

/**
 * Saveers checkout → payment boundary → voucher → redemption service tests.
 *
 * CLI ONLY. Requires a THROWAWAY MySQL/MariaDB database supplied through the
 * environment (TEST_DB_HOST, TEST_DB_NAME, TEST_DB_USER, TEST_DB_PASSWORD).
 * Every record created here is fictional and the caller drops the database
 * afterwards. Nothing in this file touches the live/SuperCool data.
 *
 *   php tests/checkout_voucher_tests.php
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../src/autoload.php';

use Saveers\Config;
use Saveers\Database;
use Saveers\Services\CheckoutException;
use Saveers\Services\CheckoutService;
use Saveers\Services\PaymentGateway;
use Saveers\Services\VoucherService;

Config::setForTesting([
    'APP_ENV'               => 'staging',
    'DB_HOST'               => getenv('TEST_DB_HOST') ?: '127.0.0.1',
    'DB_PORT'               => getenv('TEST_DB_PORT') ?: '3306',
    'DB_NAME'               => getenv('TEST_DB_NAME') ?: 'saveers_test',
    'DB_USER'               => getenv('TEST_DB_USER') ?: 'root',
    'DB_PASSWORD'           => getenv('TEST_DB_PASSWORD') ?: '',
    'STAGING_TEST_PAYMENTS' => '1', // synthetic verification, never a real charge
]);

$passed = 0;
$failed = 0;
function check(string $label, mixed $actual, mixed $expected): void
{
    global $passed, $failed;
    if ($actual === $expected) {
        $passed++;
        printf("  PASS  %-62s %s\n", $label, var_export($actual, true));
    } else {
        $failed++;
        printf("  FAIL  %-62s got %s, expected %s\n", $label, var_export($actual, true), var_export($expected, true));
    }
}
function truthy(string $label, bool $cond): void
{
    check($label, $cond, true);
}

$pdo = Database::pdo();

// ---- schema ---------------------------------------------------------------
echo "Applying migrations to the throwaway test database\n";
foreach (['001_schema.sql', '002_merchant_import.sql', '003_checkout_payments.sql', '004_catalog_sync_payment_integrity.sql'] as $file) {
    $sql = (string) file_get_contents(dirname(__DIR__) . '/migrations/' . $file);
    $statements = array_values(array_filter(array_map('trim', preg_split('/;\s*\n/', $sql) ?: []), static function (string $s): bool {
        foreach (explode("\n", $s) as $line) {
            $line = trim($line);
            if ($line !== '' && !str_starts_with($line, '--')) {
                return true;
            }
        }
        return false;
    }));
    foreach ($statements as $stmt) {
        $pdo->exec(rtrim($stmt, ";\n "));
    }
    printf("  %-32s applied (%d statements)\n", $file, count($statements));
}

// ---- fictional fixtures ---------------------------------------------------
function uuid4(): string
{
    $d = random_bytes(16);
    $d[6] = chr((ord($d[6]) & 0x0f) | 0x40);
    $d[8] = chr((ord($d[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($d), 4));
}

$pdo->prepare("INSERT INTO merchants (uuid, name, slug, status) VALUES (:u, 'Fictional Test Cafe', 'fictional-test-cafe', 'approved')")
    ->execute([':u' => uuid4()]);
$merchantId = (int) $pdo->lastInsertId();

$pdo->prepare("INSERT INTO merchants (uuid, name, slug, status) VALUES (:u, 'Other Fictional Shop', 'other-fictional-shop', 'approved')")
    ->execute([':u' => uuid4()]);
$otherMerchantId = (int) $pdo->lastInsertId();

$makeDeal = static function (
    PDO $pdo,
    int $merchantId,
    string $slug,
    int $claimCents,
    float $offer,
    float $regular,
    string $status = 'active',
    ?string $endsAt = null,
    ?int $inventoryTotal = null,
    int $inventoryClaimed = 0
): int {
    $pdo->prepare(
        'INSERT INTO deals (uuid, merchant_id, slug, title, fine_print, claim_price, claim_price_cents,
                            offer_price, regular_price, status, starts_at, ends_at, inventory_total,
                            inventory_claimed, max_per_customer, checkout_enabled)
         VALUES (:u, :m, :s, :t, :fp, :cp, :cpc, :op, :rp, :st, DATE_SUB(NOW(), INTERVAL 1 DAY), :ends, :inv, :invc, 10, 1)'
    )->execute([
        ':u'   => uuid4(),
        ':m'   => $merchantId,
        ':s'   => $slug,
        ':t'   => 'Fictional ' . $slug,
        ':fp'  => 'Fictional test terms. Not a real offer.',
        ':cp'  => $claimCents / 100,
        ':cpc' => $claimCents,
        ':op'  => $offer,
        ':rp'  => $regular,
        ':st'  => $status,
        ':ends'=> $endsAt ?? date('Y-m-d H:i:s', time() + 86400 * 30),
        ':inv' => $inventoryTotal,
        ':invc'=> $inventoryClaimed,
    ]);
    return (int) $pdo->lastInsertId();
};

$deal1  = $makeDeal($pdo, $merchantId, 'test-one-dollar', 100, 55.00, 110.00);
$deal2  = $makeDeal($pdo, $merchantId, 'test-two-dollar', 200, 40.00, 80.00);
$deal5  = $makeDeal($pdo, $merchantId, 'test-five-dollar', 500, 75.00, 150.00);
$deal10 = $makeDeal($pdo, $merchantId, 'test-ten-dollar', 1000, 120.00, 260.00);
$dealInactive = $makeDeal($pdo, $merchantId, 'test-inactive', 100, 20.00, 40.00, 'paused');
$dealExpired  = $makeDeal($pdo, $merchantId, 'test-expired', 100, 20.00, 40.00, 'active', date('Y-m-d H:i:s', time() - 3600));
$dealSoldOut  = $makeDeal($pdo, $merchantId, 'test-sold-out', 100, 20.00, 40.00, 'active', null, 5, 5);

$checkout = new CheckoutService($pdo);
$vouchers = new VoucherService($pdo);

// ---- required totals ------------------------------------------------------
echo "\nServer-calculated totals\n";
$q = $checkout->quote([['deal' => 'test-one-dollar', 'quantity' => 1]]);
check('one $1 coupon: claim subtotal', $q['claim_subtotal_cents'], 100);
check('one $1 coupon: processing fee', $q['processing_fee_cents'], 65);
check('one $1 coupon: tax', $q['tax_cents'], 0);
check('one $1 coupon: total charged today', $q['total_charged_today_cents'], 165);
check('one $1 coupon: merchant due at redemption', $q['merchant_due_cents'], 5500);

$q2 = $checkout->quote([['deal' => 'test-one-dollar', 'quantity' => 2]]);
check('two $1 coupons: processing fee', $q2['processing_fee_cents'], 130);
check('two $1 coupons: total charged today', $q2['total_charged_today_cents'], 330);

check('$2 claim total', $checkout->quote([['deal' => 'test-two-dollar', 'quantity' => 1]])['total_charged_today_cents'], 269);
check('$5 claim total', $checkout->quote([['deal' => 'test-five-dollar', 'quantity' => 1]])['total_charged_today_cents'], 581);
check('$10 claim total', $checkout->quote([['deal' => 'test-ten-dollar', 'quantity' => 1]])['total_charged_today_cents'], 1101);

// ---- browser price manipulation ------------------------------------------
echo "\nBrowser price manipulation is ignored\n";
$tampered = $checkout->quote([[
    'deal' => 'test-five-dollar', 'quantity' => 1,
    'claim_price_cents' => 1, 'unit_price' => 0.01, 'total' => 1, 'processing_fee_cents' => 0,
]]);
check('tampered claim price ignored', $tampered['claim_subtotal_cents'], 500);
check('tampered total ignored', $tampered['total_charged_today_cents'], 581);
truthy('merchant offer price never inside the Saveers charge',
    $tampered['total_charged_today_cents'] < $tampered['merchant_due_cents']);

// ---- rejected deals -------------------------------------------------------
echo "\nUnavailable coupons are rejected\n";
$expectFail = static function (string $label, callable $fn, string $code): void {
    try {
        $fn();
        check($label, 'no_error', $code);
    } catch (CheckoutException $e) {
        check($label, $e->errorCode(), $code);
    }
};
$expectFail('inactive deal rejected', static fn() => $checkout->quote([['deal' => 'test-inactive', 'quantity' => 1]]), 'deal_inactive');
$expectFail('expired deal rejected', static fn() => $checkout->quote([['deal' => 'test-expired', 'quantity' => 1]]), 'deal_expired');
$expectFail('out-of-stock deal rejected', static fn() => $checkout->quote([['deal' => 'test-sold-out', 'quantity' => 1]]), 'out_of_stock');
$expectFail('unknown deal rejected', static fn() => $checkout->quote([['deal' => 'no-such-deal', 'quantity' => 1]]), 'deal_not_found');

// ---- order creation and payment boundary ---------------------------------
echo "\nOrder, payment verification and idempotency\n";
$key = 'test-key-' . bin2hex(random_bytes(6));
$order = $checkout->createOrder(
    [['deal' => 'test-one-dollar', 'quantity' => 2]],
    ['email' => 'fictional.buyer@example.test'],
    $key
);
check('order stores server total', $order['total_charged_today_cents'], 330);
check('order starts unpaid', $order['payment_status'], PaymentGateway::isActivated() ? 'pending' : 'awaiting_activation');

$repeat = $checkout->createOrder([['deal' => 'test-one-dollar', 'quantity' => 2]], ['email' => 'fictional.buyer@example.test'], $key);
check('repeating the same request creates no duplicate order', $repeat['order_id'], $order['order_id']);
check('order count is exactly one', (int) $pdo->query('SELECT COUNT(*) FROM orders')->fetchColumn(), 1);

check('unverified payment issues no voucher', count($vouchers->issueForOrder($order['order_id'])), 0);
check('bad payment reference is refused',
    PaymentGateway::verifyAndRecord($pdo, $order['order_id'], 'not-a-test-reference')['verified'], false);
check('still no voucher after a refused payment', count($vouchers->listForOrder($order['order_id'])), 0);

$ref = 'test_' . bin2hex(random_bytes(6));
$pay = PaymentGateway::verifyAndRecord($pdo, $order['order_id'], $ref);
check('staging test payment verifies', $pay['verified'], true);
check('one transaction recorded', (int) $pdo->query("SELECT COUNT(*) FROM transactions WHERE status='succeeded'")->fetchColumn(), 1);
check('transaction amount equals the server total',
    (int) $pdo->query('SELECT amount_cents FROM transactions LIMIT 1')->fetchColumn(), 330);

$retry = PaymentGateway::verifyAndRecord($pdo, $order['order_id'], 'test_' . bin2hex(random_bytes(6)));
check('retrying the payment is a no-op duplicate', $retry['duplicate'], true);
check('still exactly one transaction', (int) $pdo->query("SELECT COUNT(*) FROM transactions WHERE status='succeeded'")->fetchColumn(), 1);

// ---- vouchers -------------------------------------------------------------
echo "\nVoucher issuance\n";
$issued = $vouchers->issueForOrder($order['order_id']);
check('two coupons produce two vouchers', count($issued), 2);
$vouchers->issueForOrder($order['order_id']);
check('re-issuing creates no duplicate voucher', count($vouchers->listForOrder($order['order_id'])), 2);

$v = $issued[0];
check('voucher snapshots the claim price', $v['claim_price_cents'], 100);
check('voucher snapshots the processing fee', $v['processing_fee_cents'], 65);
check('voucher snapshots the merchant amount due', $v['merchant_due_cents'], 5500);
check('voucher snapshots the regular value', $v['regular_price_cents'], 11000);
truthy('voucher snapshots deal and merchant names', $v['deal_title'] !== '' && $v['merchant_name'] !== '');
truthy('voucher snapshots terms', $v['terms_text'] !== '');
truthy('voucher has a QR payload and code', $v['qr_payload'] !== '' && strlen($v['code']) > 8);
check('voucher status', $v['status'], 'issued');

// ---- redemption -----------------------------------------------------------
echo "\nRedemption\n";
check('wrong merchant cannot redeem', $vouchers->redeem($v['code'], $otherMerchantId)['code'], 'wrong_merchant');
check('unknown code rejected', $vouchers->redeem('ZZZZ-ZZZZ-ZZZZ', $merchantId)['code'], 'not_found');

$r = $vouchers->redeem($v['code'], $merchantId);
check('valid voucher redeems', $r['ok'], true);
check('redemption recorded exactly once', (int) $pdo->query('SELECT COUNT(*) FROM voucher_redemptions')->fetchColumn(), 1);
check('second redemption rejected', $vouchers->redeem($v['code'], $merchantId)['code'], 'already_redeemed');
check('still exactly one redemption row', (int) $pdo->query('SELECT COUNT(*) FROM voucher_redemptions')->fetchColumn(), 1);
check('redemption records the merchant amount, never charged by Saveers',
    (int) $pdo->query('SELECT offer_paid_cents FROM voucher_redemptions LIMIT 1')->fetchColumn(), 5500);

$second = $issued[1];
$pdo->prepare("UPDATE vouchers SET status = 'refunded' WHERE code = :c")->execute([':c' => $second['code']]);
check('refunded voucher rejected', $vouchers->redeem($second['code'], $merchantId)['code'], 'refunded');
$pdo->prepare("UPDATE vouchers SET status = 'void' WHERE code = :c")->execute([':c' => $second['code']]);
check('void voucher rejected', $vouchers->redeem($second['code'], $merchantId)['code'], 'void');
$pdo->prepare("UPDATE vouchers SET status = 'issued', expires_at = DATE_SUB(NOW(), INTERVAL 1 DAY) WHERE code = :c")
    ->execute([':c' => $second['code']]);
check('expired voucher rejected', $vouchers->redeem($second['code'], $merchantId)['code'], 'expired');

// ---- consistency ----------------------------------------------------------
echo "\nConsistency across order, receipt and voucher\n";
$summary = $checkout->orderSummary($order['order_id']);
check('order summary total matches the quote', $summary['total_charged_today_cents'], 330);
check('order summary keeps merchant amount separate', $summary['merchant_due_cents'], 11000);
$sumVouchers = 0;
foreach ($vouchers->listForOrder($order['order_id']) as $row) {
    $sumVouchers += $row['claim_price_cents'] + $row['processing_fee_cents'];
}
check('voucher amounts add up to the amount charged today', $sumVouchers, 330);

// ---- storefront → MySQL catalog synchronisation ---------------------------
echo "\nCatalog synchronisation by stable source id\n";
$sync = new \Saveers\Services\CatalogSyncService($pdo);

$syncRecord = [
    'source_record_id'          => 'sf-deal-100',
    'merchant_source_record_id' => 'sf-merchant-1',
    'merchant_name'             => 'Fictional Synced Diner',
    'title'                     => 'Fictional Synced Coupon',
    'slug'                      => 'fictional-synced-coupon',
    'fine_print'                => 'Fictional synced terms. Not a real offer.',
    'claim_price_cents'         => 100,
    'offer_price_cents'         => 3000,
    'regular_price_cents'       => 6000,
    'status'                    => 'active',
    'ends_at'                   => date('Y-m-d H:i:s', time() + 86400 * 30),
    'max_per_customer'          => 2,
];

$first = $sync->sync([$syncRecord]);
check('synchronisation creates the coupon', $first['report']['deals_created'], 1);
check('synchronisation links the merchant', $first['report']['merchants_linked'], 1);

$again = $sync->sync([$syncRecord]);
check('re-synchronising updates instead of duplicating', $again['report']['deals_updated'], 1);
check('only one synced coupon exists',
    (int) $pdo->query("SELECT COUNT(*) FROM deals WHERE source_record_id = 'sf-deal-100'")->fetchColumn(), 1);
check('only one synced merchant exists',
    (int) $pdo->query("SELECT COUNT(*) FROM merchants WHERE source_record_id = 'sf-merchant-1'")->fetchColumn(), 1);

$incomplete = $sync->sync([['title' => 'No source id', 'slug' => 'no-source-id']]);
check('incomplete listing is rejected', $incomplete['report']['rejected'], 1);

$dry = $sync->sync([$syncRecord], 'storefront', true);
check('dry run writes nothing', $dry['records'][0]['status'], 'would_sync');

check('synced coupon is checkout enabled',
    (int) $pdo->query("SELECT checkout_enabled FROM deals WHERE source_record_id = 'sf-deal-100'")->fetchColumn(), 1);
check('synced coupon prices at $1.65',
    $checkout->quote([['deal' => 'fictional-synced-coupon', 'quantity' => 1]])['total_charged_today_cents'], 165);

// ---- unsynchronised coupons cannot be bought ------------------------------
echo "\nUnsynchronised coupons cannot be purchased\n";
$unsynced = $makeDeal($pdo, $merchantId, 'test-unsynced', 100, 30.00, 60.00);
$pdo->prepare('UPDATE deals SET checkout_enabled = 0 WHERE id = :id')->execute([':id' => $unsynced]);
$expectFail('unsynchronised coupon rejected at quote',
    static fn() => $checkout->quote([['deal' => 'test-unsynced', 'quantity' => 1]]), 'awaiting_sync');
$expectFail('unsynchronised coupon rejected at order',
    static fn() => $checkout->createOrder([['deal' => 'test-unsynced', 'quantity' => 1]],
        ['email' => 'fictional.buyer2@example.test'], 'key-unsynced-' . bin2hex(random_bytes(4))),
    'awaiting_sync');

$avail = $sync->availability(['fictional-synced-coupon', 'test-unsynced', 'no-such-deal', 'test-expired', 'test-sold-out']);
check('synced coupon is purchasable', $avail[0]['purchasable'], true);
check('unsynchronised coupon is not purchasable', $avail[1]['reason'], 'awaiting_sync');
check('unknown coupon is not purchasable', $avail[2]['reason'], 'awaiting_sync');
check('expired coupon is not purchasable', $avail[3]['reason'], 'expired');
check('sold-out coupon is not purchasable', $avail[4]['reason'], 'out_of_stock');

// ---- inventory and per-customer limits ------------------------------------
echo "\nInventory and per-customer limits\n";
$limited = $makeDeal($pdo, $merchantId, 'test-limited-stock', 100, 25.00, 50.00, 'active', null, 2, 0);
$stockOrder = $checkout->createOrder([['deal' => 'test-limited-stock', 'quantity' => 2]],
    ['email' => 'fictional.stock@example.test'], 'key-stock-' . bin2hex(random_bytes(4)));
check('stock is claimed when the order is created',
    (int) $pdo->query("SELECT inventory_claimed FROM deals WHERE slug = 'test-limited-stock'")->fetchColumn(), 2);
$expectFail('a second buyer cannot take sold-out stock',
    static fn() => $checkout->createOrder([['deal' => 'test-limited-stock', 'quantity' => 1]],
        ['email' => 'fictional.other@example.test'], 'key-stock2-' . bin2hex(random_bytes(4))), 'out_of_stock');

$pdo->prepare("UPDATE deals SET max_per_customer = 2 WHERE slug = 'fictional-synced-coupon'")->execute();
$limitEmail = 'fictional.limit@example.test';
$checkout->createOrder([['deal' => 'fictional-synced-coupon', 'quantity' => 2]],
    ['email' => $limitEmail], 'key-limit-' . bin2hex(random_bytes(4)));
$expectFail('the per-customer limit counts earlier orders',
    static fn() => $checkout->createOrder([['deal' => 'fictional-synced-coupon', 'quantity' => 1]],
        ['email' => $limitEmail], 'key-limit2-' . bin2hex(random_bytes(4))), 'limit_exceeded');

// ---- complete flow with order-time snapshots ------------------------------
echo "\nComplete flow: listing, cart, checkout, coupon, redemption\n";
$flowEmail = 'fictional.flow@example.test';
$flow = $checkout->createOrder([['deal' => 'fictional-synced-coupon', 'quantity' => 1]],
    ['email' => $flowEmail, 'name' => 'Fictional Flow Buyer'], 'key-flow-' . bin2hex(random_bytes(4)));
check('checkout charges $1.65, never the offer price', $flow['total_charged_today_cents'], 165);
check('the offer price stays due to the merchant', $flow['merchant_due_cents'], 3000);
check('no coupon before payment', count($vouchers->issueForOrder($flow['order_id'])), 0);

$flowPay = PaymentGateway::verifyAndRecord($pdo, $flow['order_id'], 'test_' . bin2hex(random_bytes(6)));
check('staging payment verifies', $flowPay['verified'], true);
$flowVouchers = $vouchers->issueForOrder($flow['order_id']);
check('one coupon delivered', count($flowVouchers), 1);

$fv = $flowVouchers[0];
check('coupon keeps the claim price', $fv['claim_price_cents'], 100);
check('coupon keeps the $0.65 processing fee', $fv['processing_fee_cents'], 65);
check('coupon keeps the regular value', $fv['regular_price_cents'], 6000);
check('coupon keeps the merchant amount due', $fv['merchant_due_cents'], 3000);
check('coupon keeps the merchant name', $fv['merchant_name'], 'Fictional Synced Diner');
truthy('coupon keeps the terms', str_contains($fv['terms_text'], 'Fictional synced terms'));
truthy('coupon keeps an expiry', $fv['expires_at'] !== null);
truthy('coupon carries a QR payload and code', $fv['qr_payload'] === 'saveers:voucher:' . $fv['code']);

// The listing changes AFTER the sale: the coupon must not change with it.
$pdo->prepare("UPDATE deals SET title = 'Changed Later', fine_print = 'Changed terms',
                  regular_price = 999.00, offer_price = 1.00
                WHERE source_record_id = 'sf-deal-100'")->execute();
$afterChange = $vouchers->findByCode($fv['code']);
check('a later listing change cannot alter the coupon value', $afterChange['regular_price_cents'], 6000);
check('a later listing change cannot alter the coupon terms', $afterChange['terms_text'], $fv['terms_text']);
check('a later listing change cannot alter the merchant amount', $afterChange['merchant_due_cents'], 3000);
$snapItem = $pdo->query('SELECT merchant_name, deal_slug, regular_price_cents, terms_text, expires_at
                           FROM order_items WHERE order_id = ' . (int) $flow['order_id'])->fetch();
check('the order keeps its own merchant snapshot', $snapItem['merchant_name'], 'Fictional Synced Diner');
check('the order keeps its own coupon reference', $snapItem['deal_slug'], 'fictional-synced-coupon');
check('the order keeps its own regular value', (int) $snapItem['regular_price_cents'], 6000);

$flowRedeem = $vouchers->redeem($fv['code'], (int) $pdo->query("SELECT id FROM merchants WHERE source_record_id = 'sf-merchant-1'")->fetchColumn());
check('the coupon redeems at the right business', $flowRedeem['ok'], true);
check('the coupon is marked redeemed', $vouchers->findByCode($fv['code'])['status'], 'redeemed');
truthy('the redemption is timestamped for the customer record', $vouchers->findByCode($fv['code'])['redeemed_at'] !== null);
check('the merchant record shows the amount collected at the counter',
    (int) $pdo->query('SELECT offer_paid_cents FROM voucher_redemptions ORDER BY id DESC LIMIT 1')->fetchColumn(), 3000);
check('the coupon cannot be redeemed twice',
    $vouchers->redeem($fv['code'], (int) $pdo->query("SELECT id FROM merchants WHERE source_record_id = 'sf-merchant-1'")->fetchColumn())['code'],
    'already_redeemed');

// ---- payment can only be proved by a verified webhook ---------------------
echo "\nPayment proof\n";
$webhookOrder = $checkout->createOrder([['deal' => 'test-two-dollar', 'quantity' => 1]],
    ['email' => 'fictional.webhook@example.test'], 'key-wh-' . bin2hex(random_bytes(4)));
$unsigned = PaymentGateway::handleStripeWebhook($pdo, json_encode(['id' => 'evt_1', 'type' => 'payment_intent.succeeded']) ?: '', 't=1,v1=deadbeef');
check('an unverifiable payment notification is refused', $unsigned['accepted'], false);
check('the unpaid order stays unpaid',
    (string) $pdo->query('SELECT payment_status FROM orders WHERE id = ' . (int) $webhookOrder['order_id'])->fetchColumn(),
    'awaiting_activation');
check('no coupon is issued for the unpaid order', count($vouchers->issueForOrder($webhookOrder['order_id'])), 0);
check('no payment event was recorded for an unverified notification',
    (int) $pdo->query('SELECT COUNT(*) FROM payment_events')->fetchColumn(), 0);

echo "\n" . str_repeat('-', 90) . "\n";
printf("%d passed, %d failed\n", $passed, $failed);
exit($failed === 0 ? 0 : 1);
