import React, { useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Loader2, ScanLine, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { db } from '@/lib/db';
import { formatDate, formatDateTime, money } from '@/lib/format';
import { cn } from '@/lib/utils';

type CheckResult = {
  result: string;
  message: string;
  voucher?: {
    code: string;
    status: string;
    deal_title: string | null;
    merchant_name: string | null;
    buyer_name: string | null;
    expires_at: string | null;
    paid_cents: number;
    redeemed_at?: string | null;
    created_at?: string;
  };
};

const TONE: Record<string, { className: string; icon: React.ElementType; label: string }> = {
  valid: { className: 'bg-primary/10 text-primary ring-primary/30', icon: CheckCircle2, label: 'Valid' },
  redeemed: {
    className: 'bg-primary/10 text-primary ring-primary/30',
    icon: CheckCircle2,
    label: 'Redeemed just now',
  },
  already_redeemed: {
    className: 'bg-amber-100 text-amber-800 ring-amber-300',
    icon: AlertTriangle,
    label: 'Already redeemed',
  },
  expired: { className: 'bg-rose-100 text-rose-700 ring-rose-300', icon: XCircle, label: 'Expired' },
  not_found: { className: 'bg-rose-100 text-rose-700 ring-rose-300', icon: XCircle, label: 'Not found' },
  wrong_merchant: {
    className: 'bg-rose-100 text-rose-700 ring-rose-300',
    icon: XCircle,
    label: 'Different business',
  },
  unpaid: {
    className: 'bg-amber-100 text-amber-800 ring-amber-300',
    icon: AlertTriangle,
    label: 'Payment pending',
  },
};

export const RedeemTool: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'check' | 'redeem' | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const call = async (action: 'check' | 'redeem') => {
    if (!code.trim()) return;
    setBusy(action);
    setError(null);
    try {
      const { data, error: fnError } = await db.functions.invoke('redeem-voucher', {
        body: { code: code.trim().toUpperCase(), action },
      });
      if (fnError) throw new Error(fnError.message);
      if (data?.error) throw new Error(data.error);
      setResult(data as CheckResult);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Could not check that code.');
    } finally {
      setBusy(null);
    }
  };

  const tone = result ? TONE[result.result] ?? TONE.not_found : null;
  const ToneIcon = tone?.icon ?? CheckCircle2;

  return (
    <div className={cn('rounded-2xl bg-card p-6 ring-1 ring-border', compact && 'p-5')}>
      <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold">
        <ScanLine className="h-5 w-5 text-primary" />
        Redeem a voucher
      </h2>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Type or scan the code from the customer&apos;s voucher. Check it first, then mark it redeemed
        once you have provided the service.
      </p>

      <form
        className="mt-5 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          call('check');
        }}
      >
        <label htmlFor="voucher-code" className="sr-only">
          Voucher code
        </label>
        <Input
          id="voucher-code"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setResult(null);
          }}
          placeholder="SAV-XXXX-XXXX"
          autoComplete="off"
          className="h-12 font-mono text-base uppercase tracking-widest"
        />
        <Button type="submit" size="lg" variant="outline" disabled={busy !== null} className="h-12 rounded-xl">
          {busy === 'check' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          <span className="ml-1.5">Check</span>
        </Button>
      </form>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {result && tone && (
        <div className={cn('mt-5 rounded-2xl p-5 ring-1', tone.className)}>
          <div className="flex items-center gap-2.5">
            <ToneIcon className="h-6 w-6" />
            <div>
              <p className="font-display text-lg font-bold leading-tight">{tone.label}</p>
              <p className="text-sm opacity-90">{result.message}</p>
            </div>
          </div>

          {result.voucher && (
            <dl className="mt-4 grid gap-x-6 gap-y-2 rounded-xl bg-white/70 p-4 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-3 sm:block">
                <dt className="text-xs uppercase tracking-wide opacity-70">Deal</dt>
                <dd className="font-semibold text-foreground">{result.voucher.deal_title}</dd>
              </div>
              <div className="flex justify-between gap-3 sm:block">
                <dt className="text-xs uppercase tracking-wide opacity-70">Customer</dt>
                <dd className="font-semibold text-foreground">
                  {result.voucher.buyer_name || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3 sm:block">
                <dt className="text-xs uppercase tracking-wide opacity-70">Paid</dt>
                <dd className="font-semibold text-foreground">{money(result.voucher.paid_cents)}</dd>
              </div>
              <div className="flex justify-between gap-3 sm:block">
                <dt className="text-xs uppercase tracking-wide opacity-70">
                  {result.voucher.redeemed_at ? 'Redeemed' : 'Expires'}
                </dt>
                <dd className="font-semibold text-foreground">
                  {result.voucher.redeemed_at
                    ? formatDateTime(result.voucher.redeemed_at)
                    : formatDate(result.voucher.expires_at)}
                </dd>
              </div>
            </dl>
          )}

          {result.result === 'valid' && (
            <Button
              size="lg"
              className="mt-4 h-12 w-full rounded-xl"
              disabled={busy !== null}
              onClick={() => call('redeem')}
            >
              {busy === 'redeem' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                'Mark as redeemed'
              )}
            </Button>
          )}

          {result.result === 'redeemed' && (
            <Button
              variant="outline"
              className="mt-4 w-full rounded-xl bg-white"
              onClick={() => {
                setCode('');
                setResult(null);
              }}
            >
              Scan the next voucher
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default RedeemTool;
