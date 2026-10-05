/**
 * One adapter for the Merchant Import screen and the Claim Review Queue.
 *
 * It dispatches to either the existing browser-storage demonstration store
 * (Checkpoint #2, still the default everywhere) or the protected PHP/MySQL
 * staging API (Checkpoint #3), according to the staging mode switch.
 *
 * The local store is intentionally kept; nothing is removed here.
 */

import type { ImportRecord } from '@/lib/merchantImport';
import * as local from '@/lib/importStaging';
import * as api from '@/lib/stagingApi';
import { isApiMode, stagingMode, STAGING_MODE_LABEL } from '@/lib/stagingMode';

export const activeMode = () => stagingMode();
export const activeModeLabel = () => STAGING_MODE_LABEL[stagingMode()];

/** Approve records after administrator review. Creates unclaimed listings only. */
export async function approveRecords(
  records: ImportRecord[],
  approvedBy: string,
  batchFile: string,
  serverRecordIds?: number[],
): Promise<{ approved: number }> {
  if (isApiMode() && serverRecordIds?.length) {
    const result = await api.batchApprove(serverRecordIds, `Approved from the Saveers import screen (${batchFile}).`);
    return { approved: result.approved.length };
  }
  return { approved: local.approveRecords(records, approvedBy, batchFile).length };
}

export async function listMerchants(): Promise<Array<Record<string, unknown>>> {
  if (isApiMode()) {
    const batches = await api.listBatches();
    const newest = batches[0] as { id?: number } | undefined;
    const rows = newest?.id ? await api.listRecords(newest.id, 'unclaimed') : [];
    return rows as unknown as Array<Record<string, unknown>>;
  }
  return local.listStagedMerchants() as unknown as Array<Record<string, unknown>>;
}

export async function listClaims(): Promise<Array<Record<string, unknown>>> {
  if (isApiMode()) return (await api.listClaims()) as unknown as Array<Record<string, unknown>>;
  return local.listClaims() as unknown as Array<Record<string, unknown>>;
}

export async function decideClaim(
  id: string | number,
  status: 'approved' | 'rejected' | 'more_info_requested',
  decidedBy: string,
  note: string,
): Promise<void> {
  if (isApiMode()) {
    await api.decideClaim(Number(id), status, note);
    return;
  }
  local.decideClaim(String(id), status, decidedBy, note);
}

export async function submitClaim(
  input: Parameters<typeof local.submitClaim>[0],
): Promise<{ reference: string; status: string }> {
  if (isApiMode()) {
    const result = await api.submitClaim({
      merchant_id: input.merchant_id ? Number(input.merchant_id) : 0,
      claimant_name: input.claimant_name,
      business_name: input.business_name,
      business_phone: input.business_phone,
      business_email: input.business_email,
      claimant_role: input.claimant_role,
      verification_method: input.verification_method,
      explanation: input.explanation,
      authorization_confirmed: input.authorization_confirmed,
    });
    return { reference: result.reference, status: result.status };
  }
  const claim = local.submitClaim(input);
  return { reference: claim.id, status: claim.status };
}
