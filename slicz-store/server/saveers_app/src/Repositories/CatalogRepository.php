<?php
declare(strict_types=1);

namespace Saveers\Repositories;

use PDO;
use Saveers\Http\Validator;

/**
 * Read-only public catalog queries.
 *
 * VISIBILITY RULE (applied to every query in this class):
 *   deal.status = 'active' AND deal.deleted_at IS NULL
 *   AND merchant.status = 'approved' AND merchant.deleted_at IS NULL
 *   AND (starts_at IS NULL OR starts_at <= UTC_NOW)
 *   AND (ends_at   IS NULL OR ends_at   >= UTC_NOW)
 *
 * Draft, pending, scheduled, paused, expired, rejected and archived deals are
 * never returned. No private column is ever selected.
 */
final class CatalogRepository
{
    /** Public-safe column list. Private columns are deliberately absent. */
    private const DEAL_COLUMNS = "
        d.uuid                AS id,
        d.slug,
        d.title,
        d.tagline,
        d.description,
        d.fine_print,
        d.claim_price,
        d.claim_price_cents,
        d.offer_price,
        d.regular_price,
        d.discount_percent,
        d.starts_at,
        d.ends_at,
        d.hero_image_path,
        d.rating_avg,
        d.rating_count,
        d.is_featured,
        c.slug  AS category_slug,
        c.name  AS category_name,
        t.slug  AS territory_slug,
        t.name  AS territory_name,
        m.slug  AS merchant_slug,
        m.name  AS merchant_name,
        m.tagline AS merchant_tagline,
        m.logo_path AS merchant_logo_path,
        m.rating_avg AS merchant_rating,
        l.neighborhood,
        l.city,
        l.state,
        l.postal_code,
        l.latitude,
        l.longitude
    ";

    private const FROM = "
        FROM deals d
        JOIN merchants m            ON m.id = d.merchant_id
        LEFT JOIN categories c       ON c.id = d.category_id
        LEFT JOIN territories t      ON t.id = d.territory_id
        LEFT JOIN merchant_locations l ON l.id = d.location_id
    ";

    private const VISIBLE = "
        d.deleted_at IS NULL
        AND d.status = 'active'
        AND m.deleted_at IS NULL
        AND m.status = 'approved'
        AND (d.starts_at IS NULL OR d.starts_at <= UTC_TIMESTAMP())
        AND (d.ends_at   IS NULL OR d.ends_at   >= UTC_TIMESTAMP())
    ";

    private const SORTS = [
        'newest'       => 'd.created_at DESC',
        'ending_soon'  => 'd.ends_at IS NULL, d.ends_at ASC',
        'price_low'    => 'd.claim_price_cents ASC, d.offer_price ASC',
        'price_high'   => 'd.claim_price_cents DESC, d.offer_price DESC',
        'rating'       => 'd.rating_avg DESC, d.rating_count DESC',
        'popular'      => 'd.inventory_claimed DESC, d.rating_count DESC',
        'discount'     => 'd.discount_percent DESC',
    ];

    public function __construct(private PDO $pdo)
    {
    }

    /** @return array<int,array<string,mixed>> */
    public function categories(): array
    {
        $sql = "SELECT c.slug, c.name, c.description, c.icon, c.sort_order,
                       (SELECT COUNT(*) FROM deals d JOIN merchants m ON m.id = d.merchant_id
                        WHERE d.category_id = c.id AND " . self::VISIBLE . ") AS deal_count
                FROM categories c
                WHERE c.is_active = 1 AND c.deleted_at IS NULL
                ORDER BY c.sort_order ASC, c.name ASC";
        return $this->pdo->query($sql)->fetchAll();
    }

    /** @return array<int,array<string,mixed>> */
    public function territories(): array
    {
        $sql = "SELECT t.slug, t.name, t.region, t.country_code, t.timezone, t.latitude, t.longitude,
                       (SELECT COUNT(*) FROM deals d JOIN merchants m ON m.id = d.merchant_id
                        WHERE d.territory_id = t.id AND " . self::VISIBLE . ") AS deal_count
                FROM territories t
                WHERE t.is_active = 1 AND t.deleted_at IS NULL
                ORDER BY t.name ASC";
        return $this->pdo->query($sql)->fetchAll();
    }

    /**
     * @param array<string,mixed> $f validated filters
     * @return array{items:array<int,array<string,mixed>>,total:int}
     */
    public function deals(array $f): array
    {
        $where  = [self::VISIBLE];
        $params = [];

        if (!empty($f['q'])) {
            // Case-insensitive partial match across deal text, category,
            // location text AND merchant/store name. utf8mb4_unicode_ci is a
            // case-insensitive collation, so LIKE is already case-insensitive.
            $where[] = "(d.title LIKE :q1 ESCAPE '\\\\'
                      OR d.tagline LIKE :q2 ESCAPE '\\\\'
                      OR d.description LIKE :q3 ESCAPE '\\\\'
                      OR c.name LIKE :q4 ESCAPE '\\\\'
                      OR l.neighborhood LIKE :q5 ESCAPE '\\\\'
                      OR l.city LIKE :q6 ESCAPE '\\\\'
                      OR m.name LIKE :q7 ESCAPE '\\\\')";
            $like = Validator::likeTerm((string) $f['q']);
            for ($i = 1; $i <= 7; $i++) {
                $params[':q' . $i] = $like;
            }
        }

        if (!empty($f['category'])) {
            $where[] = 'c.slug = :category';
            $params[':category'] = $f['category'];
        }
        if (!empty($f['merchant'])) {
            $where[] = 'm.slug = :merchant';
            $params[':merchant'] = $f['merchant'];
        }
        if (!empty($f['territory'])) {
            $where[] = 't.slug = :territory';
            $params[':territory'] = $f['territory'];
        }
        if (isset($f['min_price_cents'])) {
            $where[] = 'd.claim_price_cents >= :minp';
            $params[':minp'] = (int) $f['min_price_cents'];
        }
        if (isset($f['max_price_cents'])) {
            $where[] = 'd.claim_price_cents <= :maxp';
            $params[':maxp'] = (int) $f['max_price_cents'];
        }
        if (isset($f['min_rating'])) {
            $where[] = 'd.rating_avg >= :minr';
            $params[':minr'] = (float) $f['min_rating'];
        }
        if (!empty($f['featured'])) {
            $where[] = 'd.is_featured = 1';
        }

        $whereSql = 'WHERE ' . implode(' AND ', $where);
        $order    = self::SORTS[$f['sort'] ?? 'newest'] ?? self::SORTS['newest'];
        $perPage  = (int) ($f['per_page'] ?? 24);
        $page     = (int) ($f['page'] ?? 1);
        $offset   = ($page - 1) * $perPage;

        $countStmt = $this->pdo->prepare('SELECT COUNT(*) ' . self::FROM . ' ' . $whereSql);
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        // LIMIT/OFFSET are integers validated upstream and cast here.
        $sql = 'SELECT ' . self::DEAL_COLUMNS . self::FROM . ' ' . $whereSql
             . ' ORDER BY ' . $order . ' LIMIT ' . $perPage . ' OFFSET ' . $offset;
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);

        return ['items' => $stmt->fetchAll(), 'total' => $total];
    }

    /** @return array<string,mixed>|null */
    public function dealBySlug(string $slug): ?array
    {
        $sql = 'SELECT ' . self::DEAL_COLUMNS . self::FROM
             . ' WHERE ' . self::VISIBLE . ' AND d.slug = :slug LIMIT 1';
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([':slug' => $slug]);
        $deal = $stmt->fetch();
        if ($deal === false) {
            return null;
        }

        $imgs = $this->pdo->prepare(
            'SELECT i.path, i.alt_text FROM deal_images i
             JOIN deals d ON d.id = i.deal_id
             WHERE d.uuid = :uuid AND i.deleted_at IS NULL
             ORDER BY i.sort_order ASC'
        );
        $imgs->execute([':uuid' => $deal['id']]);
        $deal['images'] = $imgs->fetchAll();

        $revs = $this->pdo->prepare(
            "SELECT r.rating, r.title, r.body, r.author_name, r.created_at
             FROM reviews r JOIN deals d ON d.id = r.deal_id
             WHERE d.uuid = :uuid AND r.status = 'published' AND r.deleted_at IS NULL
             ORDER BY r.created_at DESC LIMIT 20"
        );
        $revs->execute([':uuid' => $deal['id']]);
        $deal['reviews'] = $revs->fetchAll();

        $sched = $this->pdo->prepare(
            'SELECT s.day_of_week, s.start_time, s.end_time
             FROM deal_schedules s JOIN deals d ON d.id = s.deal_id
             WHERE d.uuid = :uuid AND s.deleted_at IS NULL
             ORDER BY s.day_of_week ASC'
        );
        $sched->execute([':uuid' => $deal['id']]);
        $deal['schedule'] = $sched->fetchAll();

        return $deal;
    }

    /** @return array<string,mixed>|null */
    public function merchantBySlug(string $slug): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT m.uuid AS id, m.slug, m.name, m.tagline, m.description,
                    m.logo_path, m.hero_image_path, m.website_url,
                    m.public_phone, m.public_email, m.rating_avg, m.rating_count
             FROM merchants m
             WHERE m.slug = :slug AND m.status = 'approved' AND m.deleted_at IS NULL
             LIMIT 1"
        );
        $stmt->execute([':slug' => $slug]);
        $row = $stmt->fetch();
        return $row === false ? null : $row;
    }
}
