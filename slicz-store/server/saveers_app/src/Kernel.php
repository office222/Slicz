<?php
declare(strict_types=1);

namespace Saveers;

use Saveers\Controllers\CatalogController;
use Saveers\Http\RateLimiter;
use Saveers\Http\Response;
use Saveers\Support\Logger;
use Throwable;

/**
 * Front controller for the public catalog API.
 *
 * PENDING (deliberately NOT implemented in this step):
 *   - authentication / sessions
 *   - CSRF protection for state-changing routes
 *   - role and territory enforcement
 *   - any write endpoint, payments, vouchers or email
 * There is no placeholder security here; nothing pretends to authenticate.
 */
final class Kernel
{
    public static function handle(): void
    {
        Config::load();
        Response::sendSecurityHeaders();
        Response::sendCorsHeaders($_SERVER['HTTP_ORIGIN'] ?? null);

        // Production never displays PHP errors to the client.
        ini_set('display_errors', Config::debug() ? '1' : '0');
        error_reporting(E_ALL);

        $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        if ($method === 'OPTIONS') {
            http_response_code(204);
            return;
        }
        if ($method !== 'GET' && $method !== 'HEAD') {
            Response::error('method_not_allowed', 'Only read requests are supported by this API.', 405);
            return;
        }

        $path = self::path();

        try {
            $pdo = Database::pdo();

            if (!(new RateLimiter($pdo))->allow(RateLimiter::clientIdentifier())) {
                header('Retry-After: ' . Config::int('RATE_LIMIT_WINDOW_SECONDS', 60));
                Response::error('rate_limited', 'Too many requests. Please try again shortly.', 429);
                return;
            }

            $c = new CatalogController($pdo);
            $query = $_GET ?? [];

            if ($path === '' || $path === 'health') {
                $c->health();
                return;
            }
            if ($path === 'categories')  { $c->categories();  return; }
            if ($path === 'territories') { $c->territories(); return; }
            if ($path === 'deals')       { $c->deals($query); return; }

            if (preg_match('#^deals/([A-Za-z0-9\-]{1,200})$#', $path, $m) === 1) {
                $c->dealBySlug($m[1]);
                return;
            }
            if (preg_match('#^merchants/([A-Za-z0-9\-]{1,200})/deals$#', $path, $m) === 1) {
                $c->merchantDeals($m[1], $query);
                return;
            }

            Response::error('not_found', 'Unknown endpoint.', 404);
        } catch (Throwable $e) {
            Logger::error('Unhandled API error', ['exception' => get_class($e), 'path' => $path]);
            Response::error(
                'server_error',
                'The service is temporarily unavailable. Please try again.',
                500,
                ['message' => $e->getMessage()] // shown only when APP_DEBUG and non-production
            );
        }
    }

    private static function path(): string
    {
        $uri  = (string) ($_SERVER['REQUEST_URI'] ?? '/');
        $path = parse_url($uri, PHP_URL_PATH) ?: '/';
        $base = Config::get('API_BASE_PATH', '/api') ?? '/api';
        if ($base !== '' && str_starts_with($path, $base)) {
            $path = substr($path, strlen($base));
        }
        $path = trim($path, '/');
        // Tolerate servers without URL rewriting (/api/index.php/deals).
        if ($path === 'index.php' || str_starts_with($path, 'index.php/')) {
            $path = trim(substr($path, strlen('index.php')), '/');
        }
        return $path;
    }
}
