/**
 * Saveers staging backend configuration.
 *
 * Checkpoint #4: the Merchant Import, Unclaimed Listing and Claim interfaces
 * talk to the deployed PHP/MySQL API. When the finished frontend is hosted on
 * saveers.com the API is same-origin, so the default base is a relative path.
 *
 * A different base may be configured for development only. No credential,
 * password or private server secret is ever placed in frontend configuration.
 *
 * The storefront, search and checkout are unaffected and continue to use the
 * existing hosted backend.
 */

export type StagingMode = 'local' | 'api';

/** Same-origin default used on saveers.com. */
export const DEFAULT_API_BASE = '/saveers-staging/api';

/** Optional development override, e.g. https://staging.example.com/saveers-staging/api */
export const STAGING_API_BASE_URL: string =
  (import.meta.env.VITE_SAVEERS_STAGING_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  DEFAULT_API_BASE;

/**
 * Checkpoint #2's browser-storage demonstration store is retained in the
 * codebase but is no longer used by the importer or claim screens. The server
 * is authoritative; there is no silent fallback to local writes.
 */
export function stagingMode(): StagingMode {
  return 'api';
}

export const isApiMode = (): boolean => true;

export const STAGING_MODE_LABEL: Record<StagingMode, string> = {
  local: 'Local demonstration (browser storage only)',
  api: 'Protected Saveers staging API',
};

/** Retained for compatibility with the older local demonstration adapter. */
export function setStagingMode(_mode: StagingMode): void {
  /* no-op: the server is authoritative from Checkpoint #4 onwards */
}
