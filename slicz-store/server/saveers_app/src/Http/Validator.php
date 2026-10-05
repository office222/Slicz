<?php
declare(strict_types=1);

namespace Saveers\Http;

/**
 * Input validation and normalisation for query-string parameters.
 * Everything that reaches SQL is bound through PDO; these helpers additionally
 * constrain shape, length and allowed values.
 */
final class Validator
{
    public static function text(array $src, string $key, int $max = 120): ?string
    {
        $raw = $src[$key] ?? null;
        if (!is_string($raw)) {
            return null;
        }
        // collapse whitespace, trim, strip control characters
        $v = preg_replace('/[\x00-\x1F\x7F]/u', '', $raw) ?? '';
        $v = trim(preg_replace('/\s+/u', ' ', $v) ?? '');
        if ($v === '') {
            return null;
        }
        return mb_substr($v, 0, $max);
    }

    public static function slug(array $src, string $key): ?string
    {
        $v = self::text($src, $key, 200);
        if ($v === null) {
            return null;
        }
        return preg_match('/^[a-z0-9][a-z0-9\-]{0,199}$/i', $v) === 1 ? strtolower($v) : null;
    }

    public static function slugValue(string $value): ?string
    {
        $v = strtolower(trim($value));
        return preg_match('/^[a-z0-9][a-z0-9\-]{0,199}$/', $v) === 1 ? $v : null;
    }

    public static function intVal(array $src, string $key, int $min, int $max, ?int $default = null): ?int
    {
        $raw = $src[$key] ?? null;
        if ($raw === null || $raw === '' || !is_string($raw) || !preg_match('/^\d{1,9}$/', $raw)) {
            return $default;
        }
        return max($min, min($max, (int) $raw));
    }

    /** Money in dollars -> integer cents. */
    public static function cents(array $src, string $key): ?int
    {
        $raw = $src[$key] ?? null;
        if (!is_string($raw) || !preg_match('/^\d{1,6}(\.\d{1,2})?$/', trim($raw))) {
            return null;
        }
        return (int) round(((float) trim($raw)) * 100);
    }

    public static function rating(array $src, string $key): ?float
    {
        $raw = $src[$key] ?? null;
        if (!is_string($raw) || !preg_match('/^[0-5](\.\d)?$/', trim($raw))) {
            return null;
        }
        return (float) trim($raw);
    }

    /** @param string[] $allowed */
    public static function enum(array $src, string $key, array $allowed, string $default): string
    {
        $raw = $src[$key] ?? null;
        return (is_string($raw) && in_array($raw, $allowed, true)) ? $raw : $default;
    }

    /** Escapes LIKE metacharacters so user input cannot alter the pattern. */
    public static function likeTerm(string $term): string
    {
        return '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $term) . '%';
    }
}
