<?php
declare(strict_types=1);

/**
 * Synchronise storefront merchants and coupons into Saveers MySQL.
 *
 * Protected: requires the staging administrator session and a valid CSRF token.
 * Prices arrive only through this administrator-controlled import; a shopper can
 * never reach it. A coupon becomes purchasable only once it is synchronised and
 * complete.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;
use Saveers\Services\CatalogSyncService;

Api::requireMethod('POST');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::requireAdmin($pdo);

    $body    = Api::jsonBody();
    $records = (array) ($body['records'] ?? []);
    $source  = (string) ($body['source_system'] ?? CatalogSyncService::DEFAULT_SOURCE);
    $dryRun  = (bool) ($body['dry_run'] ?? false);

    if ($records === []) {
        Api::fail('invalid_request', 'Send at least one listing to synchronise.', 422);
    }
    if (count($records) > 500) {
        Api::fail('too_many_records', 'Send at most 500 listings per synchronisation.', 422);
    }

    $result = (new CatalogSyncService($pdo))->sync($records, $source, $dryRun);
    Api::audit($pdo, 'catalog.sync', 'deal', null, ['dry_run' => $dryRun, 'report' => $result['report']]);

    Api::ok($result);
});
