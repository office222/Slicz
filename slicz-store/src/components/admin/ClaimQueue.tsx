import React, { useCallback, useEffect, useState } from 'react';
import { Check, HelpCircle, Loader2, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';
import * as api from '@/lib/stagingApi';
import type { ClaimRow } from '@/lib/stagingApi';
import { formatDateTime } from '@/lib/format';

const message = (err: unknown) =>
  err instanceof Error ? err.message : 'The request could not be completed.';

/** Claim review queue — read from and decided on the Saveers PHP/MySQL API. */
export const ClaimQueue: React.FC<{ adminEmail: string }> = () => {
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setClaims(await api.listClaims());
      setError(null);
    } catch (err) {
      setError(message(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (claim: ClaimRow, decision: 'approved' | 'rejected' | 'more_info_requested') => {
    const note = (notes[claim.id] ?? '').trim();
    if (!note) {
      toast({ title: 'Record a reason for the decision', variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      await api.decideClaim(claim.id, decision, note);
      toast({
        title:
          decision === 'approved'
            ? 'Claim approved'
            : decision === 'rejected'
              ? 'Claim rejected'
              : 'More information requested',
        description: `${claim.business_name} · recorded with an audit note. No coupon or deal was created.`,
      });
      await load();
    } catch (err) {
      toast({ title: 'Decision not saved', description: message(err), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {claims.length} claim request(s) in the Saveers database. Submitting a claim never
          transfers ownership — every request waits for an administrator decision.
        </p>
        <Button variant="outline" className="rounded-xl" onClick={load}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      {error && (
        <p className="rounded-2xl bg-destructive/10 px-5 py-4 text-sm text-destructive">{error}</p>
      )}

      {!error && claims.length === 0 && (
        <p className="rounded-2xl bg-card px-6 py-14 text-center text-muted-foreground ring-1 ring-border">
          No claim requests yet.
        </p>
      )}

      {claims.map((c) => (
        <div key={c.id} className="rounded-2xl bg-card p-5 ring-1 ring-border">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-bold">{c.business_name}</h3>
            <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold capitalize text-secondary-foreground">
              {c.status.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {c.claimant_name} · {c.claimant_role} · {c.business_phone} · {c.business_email}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Preferred verification: {c.verification_method.replace(/_/g, ' ')} · Submitted{' '}
            {formatDateTime(c.submitted_at)}
            {c.decided_at ? ` · Decided ${formatDateTime(c.decided_at)} by ${c.decided_by}` : ''}
          </p>
          {c.explanation && <p className="mt-2 text-sm">{c.explanation}</p>}
          <p className="mt-2 whitespace-pre-line text-xs text-muted-foreground">
            Authorization confirmed by claimant: {c.authorization_confirmed ? 'yes' : 'no'} · Audit:{' '}
            {c.audit_note ?? '—'}
          </p>

          {c.status === 'pending' || c.status === 'more_info_requested' ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Input
                placeholder="Decision note (required, recorded in the audit trail)"
                value={notes[c.id] ?? ''}
                onChange={(e) => setNotes((n) => ({ ...n, [c.id]: e.target.value }))}
                className="max-w-sm"
              />
              <Button className="rounded-xl" onClick={() => decide(c, 'approved')} disabled={busy}>
                <Check className="mr-1.5 h-4 w-4" />
                Approve
              </Button>
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={() => decide(c, 'more_info_requested')}
                disabled={busy}
              >
                <HelpCircle className="mr-1.5 h-4 w-4" />
                Request more info
              </Button>
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={() => decide(c, 'rejected')}
                disabled={busy}
              >
                <X className="mr-1.5 h-4 w-4" />
                Reject
              </Button>
            </div>
          ) : (
            c.decision_note && (
              <p className="mt-3 text-sm text-muted-foreground">Note: {c.decision_note}</p>
            )
          )}
        </div>
      ))}
    </div>
  );
};

export default ClaimQueue;
