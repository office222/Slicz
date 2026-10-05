<?php
declare(strict_types=1);

/**
 * Saveers validation script — no database required.
 * Run:  php tests/run_tests.php
 *
 * Proves the exact required fee results:
 *   $1  -> processing $0.65 -> total today $1.65
 *   $2  -> processing $0.69 -> total today $2.69
 *   $5  -> processing $0.81 -> total today $5.81
 *   $10 -> processing $1.01 -> total today $11.01
 */

require_once __DIR__ . '/../src/autoload.php';

use Saveers\Services\FeeCalculator;

$passed = 0;
$failed = 0;

function check(string $label, mixed $actual, mixed $expected): void
{
    global $passed, $failed;
    if ($actual === $expected) {
        $passed++;
        printf("  PASS  %-58s %s\n", $label, var_export($actual, true));
    } else {
        $failed++;
        printf("  FAIL  %-58s got %s, expected %s\n", $label, var_export($actual, true), var_export($expected, true));
    }
}

echo "Saveers fee engine — \$0.61 fixed + 4% of claim price\n";
echo str_repeat('-', 90) . "\n";

$fees = new FeeCalculator(); // 61c + 4%, tax disabled

$cases = [
    [100,  65,  165,  '$1.00',  '$0.65',  '$1.65'],
    [200,  69,  269,  '$2.00',  '$0.69',  '$2.69'],
    [500,  81,  581,  '$5.00',  '$0.81',  '$5.81'],
    [1000, 101, 1101, '$10.00', '$1.01',  '$11.01'],
];

printf("%-12s %-14s %-14s %-14s %-14s\n", 'CLAIM', 'FIXED', 'PERCENT', 'PROCESSING', 'TOTAL TODAY');
foreach ($cases as [$claim, $fee, $total, $dClaim, $dFee, $dTotal]) {
    $q = $fees->quote($claim);
    printf(
        "%-12s %-14s %-14s %-14s %-14s\n",
        FeeCalculator::money($claim),
        FeeCalculator::money($q['processing_fixed_cents']),
        FeeCalculator::money($q['processing_percent_cents']),
        FeeCalculator::money($q['processing_fee_cents']),
        FeeCalculator::money($q['total_charged_today_cents'])
    );
    check("claim {$claim}c processing fee", $q['processing_fee_cents'], $fee);
    check("claim {$claim}c total charged today", $q['total_charged_today_cents'], $total);
    check("claim {$claim}c display claim", $q['display']['claim_price'], $dClaim);
    check("claim {$claim}c display processing", $q['display']['processing_fee'], $dFee);
    check("claim {$claim}c display total", $q['display']['total_charged_today'], $dTotal);
    check("claim {$claim}c tax disabled by default", $q['tax_cents'], 0);
}

echo "\nMerchant money is never collected by Saveers\n";
$q = $fees->quote(500, 5500); // $5 claim, $55 offer price
check('total charged today excludes offer price', $q['total_charged_today_cents'], 581);
check('offer price reported separately', $q['offer_price_due_merchant_cents'], 5500);

echo "\nQuantities\n";
$q = $fees->quote(200, 4400, 3);
check('3 x $2 claim subtotal', $q['claim_subtotal_cents'], 600);
check('3 x $2 processing fee', $q['processing_fee_cents'], 207);
check('3 x $2 total charged today', $q['total_charged_today_cents'], 807);

echo "\nTax support exists but is disabled by default\n";
$noTax = FeeCalculator::fromSettings(['tax_enabled' => '0', 'tax_rate_percent' => '8.25']);
check('tax ignored while disabled', $noTax->quote(1000)['tax_cents'], 0);
$withTax = FeeCalculator::fromSettings(['tax_enabled' => '1', 'tax_rate_percent' => '10.00']);
$t = $withTax->quote(1000);
check('tax applies to Saveers charges only when enabled', $t['tax_cents'], 110);
check('total with 10% tax', $t['total_charged_today_cents'], 1211);

echo "\nRounding\n";
check('claim 150c -> 61 + 6 = 67', (new FeeCalculator())->quote(150)['processing_fee_cents'], 67);
check('claim 1c -> 61 + 0 = 61', (new FeeCalculator())->quote(1)['processing_fee_cents'], 61);

echo "\n" . str_repeat('-', 90) . "\n";
printf("%d passed, %d failed\n", $passed, $failed);
exit($failed === 0 ? 0 : 1);
