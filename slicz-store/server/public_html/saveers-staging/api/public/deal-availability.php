<?php
declare(strict_types=1);

/**
 * Report whether storefront coupons can be bought from Saveers MySQL.
 *
 * Read-only. Returns no prices and no customer information: only whether each
 * coupon is purchasable and, when it is not, a plain reason.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\CatalogSyncService;

Api::requireMethod('POST', 'GET');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::throttlePublic($pdo, 'availability', 300, 3600);

    $refs = [];
    if (strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET')) === 'GET') {
        $raw = (string) ($_GET['deals'] ?? '');
        $refs = $raw === '' ? [] : array_slice(explode(',', $raw), 0, 50);
    } else {
        $body = Api::jsonBody();
        $refs = array_slice((array) ($body['deals'] ?? $body['items'] ?? []), 0, 50);
    }

    $refs = array_values(array_filter(array_map(
        static fn ($r): string => substr(trim((string) (is_array($r) ? ($r['deal'] ?? '') : $r)), 0, 191),
        $refs
    )));

    if ($refs === []) {
        Api::fail('invalid_request', 'Name at least one coupon.', 422);
    }

    Api::ok(['deals' => (new CatalogSyncService($pdo))->availability($refs)]);
});
