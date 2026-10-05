/**
 * Centralized, base-aware asset path resolver.
 *
 * Saveers-owned assets are stored in the database and API responses as
 * root-relative paths (for example `/placeholders/italian_restaurant.svg`).
 * When the frontend is hosted in a subfolder (staging: `/saveers-staging/`)
 * those paths must be prefixed with the configured application base.
 *
 * Stored paths and database records are never changed - only the URL used by
 * the browser at render time.
 */

/** Configured application base, without a trailing slash ("" at domain root). */
export function appBase(): string {
  const base = (import.meta.env.BASE_URL ?? '/').replace(/\/+$/, '');
  return base === '' || base === '/' ? '' : base;
}

/** Root-relative folders that belong to the Saveers frontend bundle. */
const OWNED_PREFIXES = ['/placeholders/', '/placeholder.svg', '/assets/', '/favicon'];

/**
 * Resolve an asset path for the current hosting base.
 * - Leaves absolute URLs (https://, //, data:, blob:) untouched.
 * - Leaves relative paths untouched.
 * - Avoids double-prefixing paths that already start with the base.
 */
export function assetPath(path: string | null | undefined): string {
  if (!path) return '';
  const value = String(path).trim();
  if (value === '') return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) return value;
  if (!value.startsWith('/')) return value;

  const base = appBase();
  if (base === '') return value;
  if (value === base || value.startsWith(`${base}/`)) return value;
  if (!OWNED_PREFIXES.some((p) => value === p || value.startsWith(p))) return value;

  return `${base}${value}`;
}
