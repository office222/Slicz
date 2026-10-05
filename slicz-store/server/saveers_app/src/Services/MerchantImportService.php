<?php
declare(strict_types=1);

namespace Saveers\Services;

/**
 * Server-side mirror of the administrator importer rules.
 *
 * Normalisation, validation, category classification and duplicate detection
 * are re-run here so the browser is never trusted. Nothing in this class
 * creates a coupon, deal, price, voucher or public listing.
 */
final class MerchantImportService
{
    public const ALLOWED_FIELDS = [
        'business_name', 'category', 'street_address', 'city', 'state', 'zip',
        'phone', 'website', 'hours', 'source_name', 'source_record_id', 'import_date',
    ];

    public const REQUIRED_FIELDS = ['business_name', 'street_address', 'city', 'state', 'zip'];

    private const FORBIDDEN_COLUMN_PATTERNS = [
        '/photo/i', '/image/i', '/logo/i', '/thumb/i', '/review/i', '/rating/i',
        '/menu/i', '/description/i', '/tagline/i', '/promo/i', '/coupon/i',
        '/deal/i', '/discount/i', '/price/i', '/email/i', '/personal/i',
    ];

    private const IMAGE_URL = '~https?://\S+\.(jpe?g|png|gif|webp|svg|bmp|tiff?)(\?\S*)?~i';

    private const CATEGORY_MATCHERS = [
        '/italian|pizzer|trattoria|pasta/i'            => 'italian_restaurant',
        '/chinese|szechuan|sichuan|dim sum/i'          => 'chinese_restaurant',
        '/greek|gyro|souvlaki|mediterran/i'            => 'greek_restaurant',
        '/american|diner|burger|steakhouse|bbq|grill/i'=> 'american_restaurant',
        '/coffee|espresso|cafe|tea house/i'            => 'coffee_shop',
        '/bakery|baker|patisserie|donut|cupcake/i'     => 'bakery',
        '/plumb|drain|septic/i'                        => 'plumber',
        '/electric(ian|al)/i'                          => 'electrician',
        '/auto|mechanic|tire|collision|body shop/i'    => 'auto_repair',
        '/salon|barber|hair|nail|spa|beauty/i'         => 'salon',
        '/pet|groom|veterin|kennel/i                 ' => 'pet_services',
    ];

    private const STATES = [
        'alabama'=>'AL','alaska'=>'AK','arizona'=>'AZ','arkansas'=>'AR','california'=>'CA',
        'colorado'=>'CO','connecticut'=>'CT','delaware'=>'DE','district of columbia'=>'DC',
        'florida'=>'FL','georgia'=>'GA','hawaii'=>'HI','idaho'=>'ID','illinois'=>'IL',
        'indiana'=>'IN','iowa'=>'IA','kansas'=>'KS','kentucky'=>'KY','louisiana'=>'LA',
        'maine'=>'ME','maryland'=>'MD','massachusetts'=>'MA','michigan'=>'MI','minnesota'=>'MN',
        'mississippi'=>'MS','missouri'=>'MO','montana'=>'MT','nebraska'=>'NE','nevada'=>'NV',
        'new hampshire'=>'NH','new jersey'=>'NJ','new mexico'=>'NM','new york'=>'NY',
        'north carolina'=>'NC','north dakota'=>'ND','ohio'=>'OH','oklahoma'=>'OK','oregon'=>'OR',
        'pennsylvania'=>'PA','rhode island'=>'RI','south carolina'=>'SC','south dakota'=>'SD',
        'tennessee'=>'TN','texas'=>'TX','utah'=>'UT','vermont'=>'VT','virginia'=>'VA',
        'washington'=>'WA','west virginia'=>'WV','wisconsin'=>'WI','wyoming'=>'WY',
    ];

    /** @param string[] $headers @return string[] */
    public static function forbiddenColumns(array $headers): array
    {
        $blocked = [];
        foreach ($headers as $h) {
            foreach (self::FORBIDDEN_COLUMN_PATTERNS as $re) {
                if (preg_match($re, $h) === 1) { $blocked[] = $h; break; }
            }
        }
        return $blocked;
    }

    public static function classifyCategory(?string $raw): array
    {
        $value = trim((string) $raw);
        if ($value === '') return ['general_local_business', false];
        $slug = strtolower(preg_replace('/[\s-]+/', '_', $value) ?? '');
        $known = ['italian_restaurant','chinese_restaurant','greek_restaurant','american_restaurant',
            'coffee_shop','bakery','plumber','electrician','auto_repair','salon','pet_services',
            'general_local_business'];
        if (in_array($slug, $known, true)) return [$slug, true];
        foreach (self::CATEGORY_MATCHERS as $re => $cat) {
            if (preg_match(trim($re), $value) === 1) return [$cat, true];
        }
        return ['general_local_business', false];
    }

    public static function normalizePhone(string $value): ?string
    {
        $d = preg_replace('/\D/', '', $value) ?? '';
        if (strlen($d) === 11 && str_starts_with($d, '1')) $d = substr($d, 1);
        return strlen($d) === 10 ? '+1' . $d : null;
    }

    public static function normalizeState(string $value): ?string
    {
        $v = trim($value);
        if (preg_match('/^[A-Za-z]{2}$/', $v) === 1) return strtoupper($v);
        return self::STATES[strtolower(preg_replace('/\s+/', ' ', $v) ?? '')] ?? null;
    }

    public static function normalizeZip(string $value): ?string
    {
        $d = preg_replace('/\D/', '', $value) ?? '';
        if (strlen($d) === 5) return $d;
        if (strlen($d) === 9) return substr($d, 0, 5) . '-' . substr($d, 5);
        return null;
    }

    public static function normalizeWebsite(string $value): ?array
    {
        $v = preg_replace('/\s+/', '', trim($value)) ?? '';
        if ($v === '') return null;
        if (preg_match('~^https?://~i', $v) !== 1) $v = 'https://' . $v;
        $host = parse_url($v, PHP_URL_HOST);
        if (!is_string($host) || preg_match('/^[a-z0-9.-]+\.[a-z]{2,}$/i', $host) !== 1) return null;
        $path = rtrim((string) (parse_url($v, PHP_URL_PATH) ?? ''), '/');
        return [
            'url'    => (parse_url($v, PHP_URL_SCHEME) ?: 'https') . '://' . $host . $path,
            'domain' => strtolower(preg_replace('/^www\./', '', $host) ?? $host),
        ];
    }

    public static function nameKey(string $value): string
    {
        $v = strtolower(str_replace('&', 'and', $value));
        $v = preg_replace('/\b(the|inc|llc|ltd|co|corp|company|restaurant|shop)\b/', '', $v) ?? $v;
        return preg_replace('/[^a-z0-9]/', '', $v) ?? '';
    }

    public static function addressKey(string $street, string $zip): string
    {
        return (preg_replace('/[^a-z0-9]/', '', strtolower($street)) ?? '')
            . '|' . substr(preg_replace('/\D/', '', $zip) ?? '', 0, 5);
    }

    /**
     * Validate and normalise one mapped row.
     * @param array<string,string> $row
     * @return array{status:string,data:array<string,mixed>,issues:string[]}
     */
    public static function processRow(array $row): array
    {
        $issues = [];
        foreach ($row as $field => $value) {
            if ($value !== '' && preg_match(self::IMAGE_URL, $value) === 1) {
                $issues[] = "Rejected: \"$field\" contains an image URL, which is never imported.";
            }
        }

        $name   = trim(preg_replace('/\s+/', ' ', $row['business_name'] ?? '') ?? '');
        $street = trim(preg_replace('/\s+/', ' ', $row['street_address'] ?? '') ?? '');
        $city   = trim($row['city'] ?? '');
        $state  = self::normalizeState($row['state'] ?? '');
        $zip    = self::normalizeZip($row['zip'] ?? '');

        if ($name === '')   $issues[] = 'Rejected: business name is missing.';
        if ($street === '') $issues[] = 'Rejected: street address is missing.';
        if ($city === '')   $issues[] = 'Rejected: city is missing.';
        if ($state === null) $issues[] = 'Rejected: state is missing or unrecognised.';
        if ($zip === null)   $issues[] = 'Rejected: ZIP code is missing or invalid.';

        $phone = null;
        if (($row['phone'] ?? '') !== '') {
            $phone = self::normalizePhone($row['phone']);
            if ($phone === null) $issues[] = 'Needs review: telephone number could not be normalised.';
        }

        $site = null;
        if (($row['website'] ?? '') !== '') {
            $site = self::normalizeWebsite($row['website']);
            if ($site === null) $issues[] = 'Needs review: website address could not be normalised.';
        }

        [$category, $matched] = self::classifyCategory($row['category'] ?? null);
        if (!$matched) $issues[] = 'Needs review: category unknown — filed as General local business.';

        $rejected = false;
        foreach ($issues as $i) { if (str_starts_with($i, 'Rejected')) { $rejected = true; break; } }

        return [
            'status' => $rejected ? 'rejected' : ($issues === [] ? 'imported' : 'needs_review'),
            'data'   => [
                'business_name'  => $name,
                'name_key'       => self::nameKey($name),
                'category_key'   => $category,
                'category_raw'   => $row['category'] ?? null,
                'street_address' => $street,
                'city'           => $city,
                'state'          => $state,
                'zip'            => $zip,
                'phone_e164'     => $phone,
                'website_url'    => $site['url']    ?? null,
                'website_domain' => $site['domain'] ?? null,
                'hours_text'     => trim($row['hours'] ?? '') ?: null,
                'source_name'    => trim($row['source_name'] ?? '') ?: 'unspecified',
                'source_record_id' => trim($row['source_record_id'] ?? '') ?: null,
                'image_path'     => '/placeholders/' . $category . '.svg',
                'image_source'   => 'saveers_generic_placeholder',
            ],
            'issues' => $issues,
        ];
    }
}
