<?php
declare(strict_types=1);

namespace Saveers\Controllers;

use PDO;
use Saveers\Http\Response;
use Saveers\Http\Validator;
use Saveers\Repositories\CatalogRepository;
use Saveers\Services\SettingsService;

/**
 * Public, read-only catalog endpoints. No writes of any kind.
 */
final class CatalogController
{
    private CatalogRepository $repo;

    public function __construct(private PDO $pdo)
    {
        $this->repo = new CatalogRepository($pdo);
    }

    public function health(): void
    {
        Response::success([
            'status'     => 'ok',
            'service'    => 'saveers-public-catalog-api',
            'version'    => '1.0.0',
            'php'        => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION,
            'database'   => 'connected',
            'time_utc'   => gmdate('c'),
            'auth'       => 'not implemented (pending)',
            'writes'     => 'disabled (read-only catalog)',
        ]);
    }

    public function categories(): void
    {
        Response::success($this->repo->categories());
    }

    public function territories(): void
    {
        Response::success($this->repo->territories());
    }

    public function deals(array $query): void
    {
        $filters = [
            'q'         => Validator::text($query, 'q', 120),
            'category'  => Validator::slug($query, 'category'),
            'territory' => Validator::slug($query, 'territory'),
            'merchant'  => Validator::slug($query, 'merchant'),
            'sort'      => Validator::enum($query, 'sort', ['newest', 'ending_soon', 'price_low', 'price_high', 'rating', 'popular', 'discount'], 'newest'),
            'page'      => Validator::intVal($query, 'page', 1, 1000, 1),
            'per_page'  => Validator::intVal($query, 'per_page', 1, 60, 24),
            'featured'  => isset($query['featured']) && $query['featured'] === '1',
        ];
        $min = Validator::cents($query, 'min_price');
        $max = Validator::cents($query, 'max_price');
        if ($min !== null) { $filters['min_price_cents'] = $min; }
        if ($max !== null) { $filters['max_price_cents'] = $max; }
        $rating = Validator::rating($query, 'min_rating');
        if ($rating !== null) { $filters['min_rating'] = $rating; }

        $result = $this->repo->deals($filters);
        $perPage = (int) $filters['per_page'];

        Response::success($result['items'], [
            'page'        => (int) $filters['page'],
            'per_page'    => $perPage,
            'total'       => $result['total'],
            'total_pages' => (int) ceil($result['total'] / max(1, $perPage)),
            'filters'     => array_filter($filters, static fn ($v) => $v !== null && $v !== false),
        ]);
    }

    public function dealBySlug(string $slug): void
    {
        $clean = Validator::slugValue($slug);
        if ($clean === null) {
            Response::error('invalid_slug', 'That deal address is not valid.', 400);
            return;
        }
        $deal = $this->repo->dealBySlug($clean);
        if ($deal === null) {
            Response::error('not_found', 'That deal is not available.', 404);
            return;
        }

        $fees = (new SettingsService($this->pdo))->feeCalculator();
        $deal['pricing'] = $fees->quote(
            (int) $deal['claim_price_cents'],
            (int) round(((float) $deal['offer_price']) * 100)
        );

        Response::success($deal);
    }

    public function merchantDeals(string $slug, array $query): void
    {
        $clean = Validator::slugValue($slug);
        if ($clean === null) {
            Response::error('invalid_slug', 'That merchant address is not valid.', 400);
            return;
        }
        $merchant = $this->repo->merchantBySlug($clean);
        if ($merchant === null) {
            Response::error('not_found', 'That merchant is not available.', 404);
            return;
        }

        $result = $this->repo->deals([
            'merchant' => $clean,
            'sort'     => Validator::enum($query, 'sort', ['newest', 'ending_soon', 'price_low', 'price_high', 'rating', 'popular', 'discount'], 'newest'),
            'page'     => Validator::intVal($query, 'page', 1, 1000, 1),
            'per_page' => Validator::intVal($query, 'per_page', 1, 60, 24),
        ]);

        Response::success(
            ['merchant' => $merchant, 'deals' => $result['items']],
            ['total' => $result['total']]
        );
    }
}
