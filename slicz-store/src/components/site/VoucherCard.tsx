import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, Store, CalendarClock, BadgeCheck, Ban, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatDate, money } from '@/lib/format';
import type { Voucher } from '@/lib/dealsApi';

const STATUS_STYLES: Record<string, { label: string; className: string; icon: React.ElementType }> = {
  active: { label: 'Ready to redeem', className: 'bg-primary/10 text-primary', icon: BadgeCheck },
  pending: { label: 'Awaiting payment', className: 'bg-amber-100 text-amber-700', icon: Clock },
  redeemed: { label: 'Redeemed', className: 'bg-slate-200 text-slate-600', icon: BadgeCheck },
  expired: { label: 'Expired', className: 'bg-rose-100 text-rose-700', icon: Ban },
  refunded: { label: 'Refunded', className: 'bg-slate-200 text-slate-600', icon: Ban },
};

type Props = {
  voucher: Voucher;
  showPrint?: boolean;
  className?: string;
};

export const VoucherCard: React.FC<Props> = ({ voucher, showPrint = false, className }) => {
  const status = STATUS_STYLES[voucher.status] ?? STATUS_STYLES.pending;
  const StatusIcon = status.icon;
  const qrValue = `${typeof window !== 'undefined' ? window.location.origin : 'https://saveers.com'}/voucher/${voucher.code}`;

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl bg-card ring-1 ring-border shadow-[0_2px_14px_-6px_rgba(15,45,55,0.18)] print:shadow-none print:ring-slate-300',
        className,
      )}
    >
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <div className="flex shrink-0 items-center justify-center rounded-xl bg-white p-3 ring-1 ring-border">
          <QRCodeSVG value={qrValue} size={116} level="M" />
        </div>

        <div className="min-w-0 flex-1">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide',
              status.className,
            )}
          >
            <StatusIcon className="h-3.5 w-3.5" />
            {status.label}
          </span>
          <h3 className="mt-2 font-display text-lg font-bold leading-snug text-foreground">
            {voucher.deal_title}
          </h3>
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <Store className="h-4 w-4" />
            {voucher.merchant_name}
          </p>

          <div className="mt-4 rounded-xl bg-muted/70 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Voucher code
            </p>
            <p className="font-mono text-xl font-bold tracking-[0.18em] text-foreground">
              {voucher.code}
            </p>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" />
              {voucher.status === 'redeemed' && voucher.redeemed_at
                ? `Redeemed ${formatDate(voucher.redeemed_at)}`
                : `Promotional value expires ${formatDate(voucher.expires_at)}`}
            </span>
            <span>Paid to Saveers {money(voucher.paid_cents)}</span>
          </div>

          {typeof voucher.merchant_due_cents === 'number' && (
            <p className="mt-3 rounded-lg bg-secondary/60 px-3 py-2 text-sm font-semibold text-secondary-foreground">
              Amount due to merchant at redemption: {money(voucher.merchant_due_cents)}
            </p>
          )}
        </div>
      </div>

      <div className="border-t border-dashed border-border bg-muted/40 px-5 py-3.5 text-xs text-muted-foreground print:bg-white">
        <p className="font-semibold text-foreground">How to redeem</p>
        <p className="mt-1">
          Show this code or QR at {voucher.merchant_name || 'the business'} during opening hours.
          Staff scan it once and it marks as redeemed. The amount you paid never expires; only the
          promotional value does.
        </p>
        {showPrint && (
          <Button
            variant="outline"
            size="sm"
            className="mt-3 rounded-full print:hidden"
            onClick={() => window.print()}
          >
            <Printer className="mr-1.5 h-4 w-4" />
            Print voucher
          </Button>
        )}
      </div>
    </div>
  );
};

export default VoucherCard;
