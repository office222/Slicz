import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, Clock, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import VoucherCard from '@/components/site/VoucherCard';
import { db } from '@/lib/db';
import { formatDateTime, money } from '@/lib/format';
import type { Voucher } from '@/lib/dealsApi';

type OrderRow = {
  id: string;
  status: string;
  subtotal: number;
  tax: number | null;
  total: number;
  buyer_email: string | null;
  created_at: string;
  paid: boolean;
};

type OrderItem = { product_name: string; quantity: number; unit_price: number; total: number };

export const OrderConfirmation: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const [params] = useSearchParams();
  const email = params.get('email') ?? '';

  const [order, setOrder] = useState<OrderRow | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { data, error: fnError } = await db.functions.invoke('get-order', {
          body: { order_id: orderId, email: email || undefined },
        });
        if (!active) return;
        if (fnError) throw new Error(fnError.message);
        if (data?.error) throw new Error(data.error);
        setOrder(data.order);
        setItems(data.items ?? []);
        setVouchers(data.vouchers ?? []);
        setError(null);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load your order.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [orderId, email, attempt]);

  // Payment confirmation arrives by webhook; re-check a few times while it lands.
  useEffect(() => {
    if (!order || order.paid || attempt >= 6) return;
    const id = window.setTimeout(() => setAttempt((a) => a + 1), 4000);
    return () => window.clearTimeout(id);
  }, [order, attempt]);

  if (loading) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center px-4 py-28">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="mt-4 text-muted-foreground">Loading your order…</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-24 text-center sm:px-6">
        <h1 className="font-display text-3xl font-extrabold">We couldn&apos;t open that order</h1>
        <p className="mt-3 text-muted-foreground">{error}</p>
        <Button asChild className="mt-7 rounded-full">
          <Link to="/account">Go to my account</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl bg-card p-7 text-center ring-1 ring-border shadow-sm">
        {order.paid ? (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
              <CheckCircle2 className="h-8 w-8 text-primary" />
            </div>
            <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight">
              You&apos;re all set
            </h1>
            <p className="mt-2 text-muted-foreground">
              Order <span className="font-mono font-semibold">{order.id.slice(0, 8)}</span> is
              confirmed. Your vouchers are below and a copy is on its way to{' '}
              <span className="font-semibold text-foreground">{order.buyer_email}</span>.
            </p>
          </>
        ) : (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
              <Clock className="h-8 w-8 text-amber-600" />
            </div>
            <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight">
              Confirming your payment
            </h1>
            <p className="mt-2 text-muted-foreground">
              This usually takes a few seconds. Your vouchers unlock the moment the payment settles —
              this page checks automatically.
            </p>
            <Button variant="outline" className="mt-5 rounded-full" onClick={() => setAttempt((a) => a + 1)}>
              Check again
            </Button>
          </>
        )}
      </div>

      <div className="mt-8 rounded-2xl bg-card p-6 ring-1 ring-border">
        <h2 className="font-display text-lg font-bold">Order summary</h2>
        <p className="mt-1 text-sm text-muted-foreground">Placed {formatDateTime(order.created_at)}</p>
        <ul className="mt-4 space-y-2.5">
          {items.map((item, i) => (
            <li key={`${item.product_name}-${i}`} className="flex justify-between gap-4 text-sm">
              <span className="text-foreground/80">
                {item.product_name} <span className="text-muted-foreground">× {item.quantity}</span>
              </span>
              <span className="font-semibold">{money(item.total)}</span>
            </li>
          ))}
        </ul>
        <Separator className="my-4" />
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Coupon claim price</dt>
            <dd>{money(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Tax</dt>
            <dd>{money(order.tax ?? 0)}</dd>
          </div>
          <div className="flex justify-between font-display text-base font-bold">
            <dt>Total charged today</dt>
            <dd>{money(order.total)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          Pay the discounted offer price directly to the merchant when you redeem your coupon.
        </p>
      </div>

      <section className="mt-10">
        <h2 className="font-display text-2xl font-extrabold tracking-tight">
          Your voucher{vouchers.length === 1 ? '' : 's'}
        </h2>
        <p className="mt-1.5 text-muted-foreground">
          Show the code or QR at the business. Every voucher has its own code.
        </p>
        <div className="mt-6 space-y-5">
          {vouchers.map((voucher) => (
            <VoucherCard key={voucher.id} voucher={voucher} showPrint />
          ))}
        </div>
      </section>

      <div className="mt-10 flex flex-col gap-3 rounded-2xl bg-secondary/60 p-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="inline-flex items-center gap-2 text-sm text-secondary-foreground">
          <Mail className="h-4 w-4" />
          Vouchers also live in your account, so you can never lose them.
        </p>
        <div className="flex gap-2">
          <Button asChild variant="outline" className="rounded-full">
            <Link to="/account">My vouchers</Link>
          </Button>
          <Button asChild className="rounded-full">
            <Link to="/deals">Find another deal</Link>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default OrderConfirmation;
