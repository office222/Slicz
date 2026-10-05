/**
 * Local staging store for the merchant importer and claim queue.
 *
 * The Saveers-controlled MySQL database is NOT connected in this checkpoint, so
 * approved records and claim requests are held in this browser's local storage
 * only. Nothing here reaches the existing hosted (SuperCool) backend, and
 * nothing here is publicly visible. When the new database is connected these
 * functions are replaced by calls to the PHP admin API.
 */

import type { ImportRecord, ImportStatus } from '@/lib/merchantImport';

const RECORDS_KEY = 'saveers.import.staging.v1';
const CLAIMS_KEY = 'saveers.claims.staging.v1';

export interface StagedMerchant extends ImportRecord {
  id: string;
  listing_status: Extract<ImportStatus, 'approved' | 'unclaimed' | 'claimed' | 'archived'>;
  approved_at: string;
  approved_by: string;
  batch_file: string;
}

export interface ClaimRequest {
  id: string;
  merchant_id: string | null;
  claimant_name: string;
  business_name: string;
  business_phone: string;
  business_email: string;
  claimant_role: string;
  verification_method: string;
  explanation: string;
  authorization_confirmed: boolean;
  status: 'pending' | 'more_info_requested' | 'approved' | 'rejected';
  submitted_at: string;
  decided_at: string | null;
  decided_by: string | null;
  decision_note: string;
  audit_note: string;
}

function read<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, rows: T[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(key, JSON.stringify(rows));
}

export const listStagedMerchants = (): StagedMerchant[] => read<StagedMerchant>(RECORDS_KEY);

export function approveRecords(
  records: ImportRecord[],
  approvedBy: string,
  batchFile: string,
): StagedMerchant[] {
  const existing = listStagedMerchants();
  const added = records.map<StagedMerchant>((r) => ({
    ...r,
    id: `${Date.now().toString(36)}-${r.line}`,
    listing_status: 'unclaimed',
    approved_at: new Date().toISOString(),
    approved_by: approvedBy,
    batch_file: batchFile,
  }));
  write(RECORDS_KEY, [...existing, ...added]);
  return added;
}

export function archiveMerchant(id: string): void {
  write(
    RECORDS_KEY,
    listStagedMerchants().map((m) => (m.id === id ? { ...m, listing_status: 'archived' } : m)),
  );
}

export function clearStaging(): void {
  write(RECORDS_KEY, []);
  write(CLAIMS_KEY, []);
}

export const listClaims = (): ClaimRequest[] => read<ClaimRequest>(CLAIMS_KEY);

export function submitClaim(
  input: Omit<
    ClaimRequest,
    'id' | 'status' | 'submitted_at' | 'decided_at' | 'decided_by' | 'decision_note' | 'audit_note'
  >,
): ClaimRequest {
  const claim: ClaimRequest = {
    ...input,
    id: `claim-${Date.now().toString(36)}`,
    status: 'pending',
    submitted_at: new Date().toISOString(),
    decided_at: null,
    decided_by: null,
    decision_note: '',
    audit_note: 'Claim received. Ownership is NOT transferred by submission.',
  };
  write(CLAIMS_KEY, [claim, ...listClaims()]);
  return claim;
}

export function decideClaim(
  id: string,
  status: ClaimRequest['status'],
  decidedBy: string,
  note: string,
): void {
  const claims = listClaims().map((c) =>
    c.id === id
      ? {
          ...c,
          status,
          decided_at: new Date().toISOString(),
          decided_by: decidedBy,
          decision_note: note,
          audit_note: `${c.audit_note} | ${status} by ${decidedBy} at ${new Date().toISOString()}`,
        }
      : c,
  );
  write(CLAIMS_KEY, claims);

  if (status === 'approved') {
    const claim = claims.find((c) => c.id === id);
    if (claim?.merchant_id) {
      write(
        RECORDS_KEY,
        listStagedMerchants().map((m) =>
          m.id === claim.merchant_id ? { ...m, listing_status: 'claimed' } : m,
        ),
      );
    }
  }
}
