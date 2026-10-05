<?php
declare(strict_types=1);

/**
 * Public read of a single imported listing, for the "Claim this business" page.
 *
 * Returns only permitted business facts plus the required disclosure. It never
 * returns claims, internal notes, import provenance, merchant photographs or
 * any deal, coupon or price — imported listings have none.
 */

require __DIR__ . '/../_init.php';

use Saveers\Http\Api;

Api::requireMethod('GET');

Api::guard(static function (): void {
    $pdo = Api::pdo();
    Api::throttlePublic($pdo, 'listing', 120, 60);

    $slug = (string) ($_GET['slug'] ?? '');
    $id   = (int) ($_GET['id'] ?? 0);
    if ($id <= 0 && preg_match('/^[A-Za-z0-9-]{1,160}$/', $slug) !== 1) {
        Api::fail('invalid_request', 'A listing identifier is required.', 400);
    }

    $stmt = $pdo->prepare(
        'SELECT m.id, m.slug, m.name, m.website_url, m.public_phone, m.listing_status,
                m.hero_image_path, m.image_source,
                r.category_key, r.street_address, r.city, r.state, r.zip, r.hours_text
           FROM merchants m
           LEFT JOIN merchant_import_records r ON r.id = m.import_record_id
          WHERE m.deleted_at IS NULL
            AND m.listing_origin = "directory_import"
            AND (m.id = :id OR m.slug = :slug)
          LIMIT 1'
    );
    $stmt->execute([':id' => $id, ':slug' => $slug]);
    $row = $stmt->fetch();

    if (!$row) {
        Api::fail('not_found', 'That listing could not be found.', 404);
    }

    Api::ok([
        'listing' => $row,
        'disclosure' => $row['listing_status'] === 'unclaimed'
            ? 'Unclaimed — business information not yet verified by the owner.'
            : 'Claimed by the business owner.',
        'claimable'      => $row['listing_status'] === 'unclaimed',
        'offers'         => [],
        'coupons'        => [],
        'image_notice'   => 'Generic Saveers category image. No merchant photograph is used.',
    ]);
});
