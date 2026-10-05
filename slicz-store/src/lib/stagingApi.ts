/**
 * Typed client for the deployed Saveers PHP/MySQL staging API.
 *
 * Contract notes (taken from the PHP endpoints, not invented here):
 *  - every response is { success, data?, meta?, error? }
 *  - the session cookie is Secure + HttpOnly + SameSite=Strict, so every
 *    request is sent with credentials: 'include'
 *  - state-changing requests must echo the CSRF token in the X-CSRF-Token
 *    header (Saveers\Csrf::HEADER)
 *  - JSON endpoints take JSON; the three CSV endpoints take multipart FormData
 *
 * Nothing here logs passwords, tokens, CSV contents or claim details, and no
 * credential is ever placed in a URL.
 */

import { STAGING_API_BASE_URL } from '@/lib/stagingMode';

export const CSRF_HEADER = 'X-CSRF-Token';

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  meta?: Record<string, unknown>;
  error?: { code: string; message: string };
}

export class StagingApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'StagingApiError';
  }
}

let csrfToken: string | null = null;

function url(path: string): string {
  return `${STAGING_API_BASE_URL}/${path.replace(/^\/+/, '')}`;
}

async function send<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (csrfToken) headers.set(CSRF_HEADER, csrfToken);

  let response: Response;
  try {
    response = await fetch(url(path), { ...init, headers, credentials: 'include' });
  } catch {
    throw new StagingApiError(
      'The Saveers staging service could not be reached from here.',
      'unreachable',
      0,
    );
  }

  let body: ApiEnvelope<T> | null = null;
  try {
    body = (await response.json()) as ApiEnvelope<T>;
  } catch {
    body = null;
  }

  if (!body) {
    throw new StagingApiError(
      'The staging service returned an unreadable response.',
      'bad_response',
      response.status,
    );
  }

  if (!response.ok || !body.success) {
    throw new StagingApiError(
      body.error?.message ?? 'The request could not be completed.',
      body.error?.code ?? 'request_failed',
      response.status,
    );
  }

  return body.data as T;
}

const postJson = <T>(path: string, payload: unknown) =>
  send<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

const postForm = <T>(path: string, form: FormData) => send<T>(path, { method: 'POST', body: form });

/* -------------------------------------------------------------- session --- */

export interface StagingSession {
  authenticated: boolean;
  admin: string | null;
  csrf_token: string;
  login_configured?: boolean;
  notice?: string;
}

export async function getSession(): Promise<StagingSession> {
  const s = await send<StagingSession>('auth/session.php');
  csrfToken = s.csrf_token ?? null;
  return s;
}

/** The plain password is used for this request only and is never stored. */
export async function login(password: string): Promise<StagingSession> {
  const s = await postJson<StagingSession>('auth/login.php', { password });
  csrfToken = s.csrf_token ?? null;
  return s;
}

export async function logout(): Promise<void> {
  try {
    await postJson('auth/logout.php', {});
  } finally {
    csrfToken = null;
  }
}

export const health = () => send<Record<string, unknown>>('health.php');

/* --------------------------------------------------------------- import --- */

export interface ImportPreview {
  headers: string[];
  forbidden_columns: string[];
  suggested_mapping: Record<string, string>;
  total_rows: number;
  sample: string[][];
  allowed_fields: string[];
  required_fields: string[];
  writes: 'none';
}

export interface DryRunRecord {
  source_line: number;
  status: 'imported' | 'needs_review' | 'possible_duplicate' | 'rejected';
  data: Record<string, unknown>;
  issues: string[];
  duplicate_reasons: string[];
}

export interface DryRunResult {
  dry_run: true;
  writes: 'none';
  report: Record<string, number>;
  records: DryRunRecord[];
  notice: string;
}

export interface CommitResult {
  batch_id: number;
  batch_uuid: string;
  report: Record<string, number>;
  published: false;
  notice: string;
}

export interface ImportBatch {
  id: number;
  uuid: string;
  filename: string;
  source_name: string;
  source_license_note: string | null;
  total_received: number;
  total_valid: number;
  total_duplicates: number;
  total_rejected: number;
  total_review: number;
  total_approved: number;
  total_published: number;
  created_at: string;
}

export interface ImportRecordRow {
  id: number;
  batch_id: number;
  source_line: number;
  status: string;
  business_name: string;
  category_key: string | null;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  phone_e164: string | null;
  website_url: string | null;
  website_domain: string | null;
  hours_text: string | null;
  source_name: string | null;
  source_record_id: string | null;
  image_path: string | null;
  image_source: string | null;
  issues: string | null;
  duplicate_reasons: string | null;
  merchant_id: number | null;
  review_note: string | null;
  created_at: string;
}

function csvForm(file: File, mapping?: Record<string, string>, extra?: Record<string, string>) {
  const form = new FormData();
  form.append('csv', file);
  if (mapping) form.append('mapping', JSON.stringify(mapping));
  for (const [k, v] of Object.entries(extra ?? {})) form.append(k, v);
  return form;
}

export const importPreview = (file: File) =>
  postForm<ImportPreview>('admin/import-preview.php', csvForm(file));

export const importDryRun = (file: File, mapping: Record<string, string>) =>
  postForm<DryRunResult>('admin/import-dry-run.php', csvForm(file, mapping));

export const importCommit = (
  file: File,
  mapping: Record<string, string>,
  sourceName: string,
  licenseNote: string,
) =>
  postForm<CommitResult>(
    'admin/import-commit.php',
    csvForm(file, mapping, { source_name: sourceName, source_license_note: licenseNote }),
  );

export const listBatches = () => send<ImportBatch[]>('admin/import-batches.php');

export const listRecords = (batchId: number, status?: string) =>
  send<ImportRecordRow[]>(
    `admin/import-records.php?batch_id=${batchId}${status ? `&status=${encodeURIComponent(status)}` : ''}`,
  );

export const approveRecord = (recordId: number, note = '') =>
  postJson<{ record_id: number; merchant_id: number; listing_status: 'unclaimed' }>(
    'admin/approve-record.php',
    { record_id: recordId, note },
  );

export const rejectRecord = (recordId: number, note: string) =>
  postJson<{ record_id: number; status: 'rejected' }>('admin/reject-record.php', {
    record_id: recordId,
    note,
  });

export const batchApprove = (recordIds: number[], note = '') =>
  postJson<{ approved: unknown[]; skipped: Array<{ record_id: number; status: string; reason: string }> }>(
    'admin/batch-approve.php',
    { record_ids: recordIds, note },
  );

/* --------------------------------------------------------------- claims --- */

export interface ClaimRow {
  id: number;
  uuid: string;
  merchant_id: number | null;
  claimant_name: string;
  business_name: string;
  business_phone: string;
  business_email: string;
  claimant_role: string;
  verification_method: string;
  explanation: string | null;
  authorization_confirmed: number;
  status: 'pending' | 'more_info_requested' | 'approved' | 'rejected';
  submitted_at: string;
  decided_at: string | null;
  decided_by: string | null;
  decision_note: string | null;
  audit_note: string | null;
}

export const listClaims = (status?: string) =>
  send<ClaimRow[]>(`admin/claims.php${status ? `?status=${encodeURIComponent(status)}` : ''}`);

export const decideClaim = (
  claimId: number,
  decision: 'approved' | 'rejected' | 'more_info_requested',
  note: string,
) =>
  postJson<{ claim_id: number; status: string; decided_by: string; audit_note: string }>(
    'admin/claims.php',
    { claim_id: claimId, decision, note },
  );

export interface ClaimSubmission {
  merchant_id?: number;
  claimant_name: string;
  business_name: string;
  business_phone: string;
  business_email: string;
  claimant_role: string;
  verification_method: string;
  explanation?: string;
  authorization_confirmed: boolean;
}

export const submitClaim = (payload: ClaimSubmission) =>
  postJson<{ reference: string; status: 'pending'; message: string }>(
    'public/submit-claim.php',
    payload,
  );

export const unclaimedListing = (slug: string) =>
  send<{
    listing: Record<string, unknown>;
    disclosure: string;
    claimable: boolean;
  }>(`public/unclaimed-listing.php?slug=${encodeURIComponent(slug)}`);

/* ------------------------------------------------------------------ */
/* Checkout — the server is the only authority on the amount charged.  */
/* ------------------------------------------------------------------ */

export interface CheckoutQuoteLine {
  slug: string;
  title: string;
  merchant_name: string;
  quantity: number;
  claim_price_cents: number;
  claim_subtotal_cents: number;
  processing_fee_cents: number;
  offer_price_cents: number;
  regular_price_cents: number;
  merchant_due_cents: number;
  line_charged_today_cents: number;
}

export interface CheckoutQuote {
  currency: string;
  coupon_count: number;
  lines: CheckoutQuoteLine[];
  claim_subtotal_cents: number;
  processing_fee_cents: number;
  tax_cents: number;
  tax_enabled: boolean;
  total_charged_today_cents: number;
  merchant_due_cents: number;
  merchant_note: string;
  payment: { activated: boolean; provider: string; message: string };
}

/**
 * Ask the PHP server to price the cart. Only deal identifiers and quantities
 * are sent; any price held in the browser is ignored by the server.
 */
export const fetchCheckoutQuote = (items: { deal: string; quantity: number }[]) =>
  postJson<CheckoutQuote>('public/checkout-quote.php', { items });
