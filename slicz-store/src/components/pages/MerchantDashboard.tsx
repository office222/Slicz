import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Loader2,
  LogOut,
  Plus,
  Eye,
  TicketCheck,
  Wallet,
  TrendingUp,
  Users,
  Pencil,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import AuthPanel from '@/components/site/AuthPanel';
import RedeemTool from '@/components/merchant/RedeemTool';
import DealBuilder from '@/components/merchant/DealBuilder';
import MerchantOnboarding from '@/components/merchant/MerchantOnboarding';
import { useShop } from '@/contexts/ShopContext';
import {
  fetchMerchantDeals,
  fetchMerchantForUser,
  fetchMerchantVouchers,
  type Deal,
  type Merchant,
  type Voucher,
} from '@/lib/dealsApi';
import { formatDate, money, percentOff } from '@/lib/format';
import { cn } from '@/lib/utils';

const STATUS_BADGE: Record<string, string> = {
  draft: 'bg-slate-200 text-slate-700',
  pending: 'bg-amber-100 text-amber-800',
  live: 'bg-primary/10 text-primary',
  rejected: 'bg-rose-100 text-rose-700',
  ended: 'bg-slate-200 text-slate-600',
};

export const MerchantDashboard: React.FC<{ initialTab?: string }> = ({ initialTab }) => {
  const { user, authReady, signOut, commissionRate } = useShop();
  const location = useLocation();
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editing, setEditing] = useState<Deal | null>(null);

  const wantsSignup = location.pathname.endsWith('/signup');

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const m = await fetchMerchantForUser(user.id).catch(() => null);
    setMerchant(m);
    if (m) {
      const [d, v] = await Promise.all([
        fetchMerchantDeals(m.id).catch(() => [] as Deal[]),
        fetchMerchantVouchers(m.id).catch(() => [] as Voucher[]),
      ]);
      setDeals(d);
      setVouchers(v);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (authReady) load();
  }, [authReady, load]);

  const stats = useMemo(() => {
    const sold = vouchers.filter((v) => v.status !== 'pending');
    const gross = sold.reduce((sum, v) => sum + v.paid_cents, 0);
    const redeemed = sold.filter((v) => v.status === 'redeemed').length;
    const buyers = new Set(sold.map((v) => v.buyer_email ?? v.id));
    const repeat = sold.length - buyers.size;
    return {
      unitsSold: sold.length,
      gross,
      commission: Math.round(gross * commissionRate),
      payout: gross - Math.round(gross * commissionRate),
      redemptionRate: sold.length ? Math.round((redeemed / sold.length) * 100) : 0,
      redeemed,
      views: deals.reduce((sum, d) => sum + (d.views ?? 0), 0),
      newCustomers: buyers.size,
      repeatCustomers: Math.max(repeat, 0),
    };
  }, [vouchers, deals, commissionRate]);

  const salesSeries = useMemo(() => {
    const days: Array<{ date: string; sales: number; revenue: number }> = [];
    for (let i = 29; i >= 0; i--) {
      const day = new Date(Date.now() - i * 86400000);
      const key = day.toISOString().slice(0, 10);
      const matching = vouchers.filter((v) => (v.created_at ?? '').slice(0, 10) === key);
      days.push({
        date: day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        sales: matching.length,
        revenue: matching.reduce((s, v) => s + v.paid_cents, 0) / 100,
      });
    }
    return days;
  }, [vouchers]);

  const dealVoucherCount = (dealId: string) =>
    vouchers.filter((v) => v.deal_id === dealId && v.status !== 'pending').length;

  if (!authReady || loading) {
    return (
      <div className="flex justify-center px-4 py-28">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-16 sm:px-6">
        <AuthPanel
          title={wantsSignup ? 'Create your merchant account' : 'Merchant login'}
          defaultMode={wantsSignup ? 'signup' : 'signin'}
          description={
            wantsSignup
              ? 'Set up a login first, then tell us about your business. Listing is free — you only pay commission when a voucher sells.'
              : 'Sign in to manage your deals, redeem vouchers and see your sales.'
          }
          onSignedIn={load}
        />
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {wantsSignup ? (
            <>
              Already listed with us?{' '}
              <Link to="/merchant" className="font-semibold text-primary hover:underline">
                Merchant login
              </Link>
            </>
          ) : (
            <>
              New to Saveers?{' '}
              <Link to="/merchant/signup" className="font-semibold text-primary hover:underline">
                Create a merchant account
              </Link>
            </>
          )}
        </p>
      </div>
    );
  }

  if (!merchant) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <MerchantOnboarding
          userId={user.id}
          email={user.email ?? ''}
          onCreated={(m) => {
            setMerchant(m);
            load();
          }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Merchant dashboard
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            {merchant.name}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {merchant.category} · {merchant.neighborhood ?? merchant.city} ·{' '}
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-xs font-semibold capitalize',
                merchant.status === 'approved'
                  ? 'bg-primary/10 text-primary'
                  : 'bg-amber-100 text-amber-800',
              )}
            >
              {merchant.status}
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            className="rounded-full"
            onClick={() => {
              setEditing(null);
              setBuilderOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            New deal
          </Button>
          <Button variant="outline" className="rounded-full" onClick={signOut}>
            <LogOut className="mr-1.5 h-4 w-4" />
            Sign out
          </Button>
        </div>
      </div>

      <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Units sold', value: stats.unitsSold.toLocaleString(), icon: TicketCheck },
          { label: 'Gross sales', value: money(stats.gross), icon: TrendingUp },
          { label: 'Your payout', value: money(stats.payout), icon: Wallet },
          { label: 'Deal views', value: stats.views.toLocaleString(), icon: Eye },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl bg-card p-5 ring-1 ring-border">
            <s.icon className="h-5 w-5 text-primary" />
            <p className="mt-3 font-display text-2xl font-extrabold">{s.value}</p>
            <p className="text-sm text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      {builderOpen ? (
        <div className="mt-8">
          <DealBuilder
            merchant={merchant}
            commissionRate={commissionRate}
            deal={editing}
            onCancel={() => {
              setBuilderOpen(false);
              setEditing(null);
            }}
            onSaved={() => {
              setBuilderOpen(false);
              setEditing(null);
              load();
            }}
          />
        </div>
      ) : (
        <Tabs defaultValue={initialTab ?? 'deals'} className="mt-8">
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 rounded-xl bg-muted p-1">
            <TabsTrigger value="deals" className="rounded-lg">
              My deals ({deals.length})
            </TabsTrigger>
            <TabsTrigger value="redeem" className="rounded-lg">
              Redeem
            </TabsTrigger>
            <TabsTrigger value="analytics" className="rounded-lg">
              Analytics
            </TabsTrigger>
          </TabsList>

          <TabsContent value="deals" className="mt-6 space-y-4">
            {deals.length === 0 && (
              <div className="rounded-2xl bg-card px-6 py-14 text-center ring-1 ring-border">
                <p className="text-muted-foreground">
                  No deals yet. Build your first offer and submit it for approval.
                </p>
                <Button
                  className="mt-5 rounded-full"
                  onClick={() => {
                    setEditing(null);
                    setBuilderOpen(true);
                  }}
                >
                  Build a deal
                </Button>
              </div>
            )}
            {deals.map((deal) => {
              const sold = Math.max(deal.quantity_sold ?? 0, dealVoucherCount(deal.id));
              const revenue = sold * deal.deal_price;
              return (
                <div key={deal.id} className="rounded-2xl bg-card p-5 ring-1 ring-border">
                  <div className="flex flex-col gap-4 lg:flex-row">
                    <img
                      src={deal.images?.[0] ?? ''}
                      alt=""
                      className="h-28 w-full rounded-xl bg-muted object-cover lg:w-44"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide',
                            STATUS_BADGE[deal.status] ?? STATUS_BADGE.draft,
                          )}
                        >
                          {deal.status}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Ends {formatDate(deal.ends_at)}
                        </span>
                      </div>
                      <h2 className="mt-2 font-display text-lg font-bold leading-snug">
                        {deal.title}
                      </h2>
                      <p className="mt-1 text-sm">
                        <span className="font-semibold">{money(deal.deal_price)}</span>{' '}
                        <span className="text-muted-foreground line-through">
                          {money(deal.original_price)}
                        </span>{' '}
                        <span className="font-semibold text-accent">
                          {percentOff(deal.original_price, deal.deal_price)}% off
                        </span>
                      </p>
                      <div className="mt-3 max-w-md">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>
                            {sold} of {deal.quantity_total} sold
                          </span>
                          <span>{deal.views ?? 0} views</span>
                        </div>
                        <Progress
                          className="mt-1.5 h-2"
                          value={
                            deal.quantity_total ? (sold / deal.quantity_total) * 100 : 0
                          }
                        />
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">
                        Revenue
                      </p>
                      <p className="font-display text-xl font-extrabold">{money(revenue)}</p>
                      <p className="text-xs text-muted-foreground">
                        payout {money(Math.round(revenue * (1 - commissionRate)))}
                      </p>
                      <div className="mt-3 flex gap-2">
                        {deal.status === 'live' && (
                          <Button asChild variant="ghost" size="sm" className="rounded-full">
                            <Link to={`/deals/${deal.slug}`}>View</Link>
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          className="rounded-full"
                          onClick={() => {
                            setEditing(deal);
                            setBuilderOpen(true);
                          }}
                        >
                          <Pencil className="mr-1.5 h-3.5 w-3.5" />
                          Edit
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </TabsContent>

          <TabsContent value="redeem" className="mt-6">
            <RedeemTool />
            <div className="mt-6 rounded-2xl bg-card p-6 ring-1 ring-border">
              <h2 className="font-display text-lg font-bold">Recent vouchers</h2>
              <ul className="mt-4 divide-y divide-border">
                {vouchers.slice(0, 8).map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="font-mono text-sm font-semibold">{v.code}</p>
                      <p className="text-xs text-muted-foreground">{v.deal_title}</p>
                    </div>
                    <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold capitalize text-secondary-foreground">
                      {v.status}
                    </span>
                  </li>
                ))}
                {vouchers.length === 0 && (
                  <li className="py-8 text-center text-sm text-muted-foreground">
                    No vouchers sold yet.
                  </li>
                )}
              </ul>
            </div>
          </TabsContent>

          <TabsContent value="analytics" className="mt-6 space-y-6">
            <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
              <h2 className="font-display text-lg font-bold">Sales over the last 30 days</h2>
              <div className="mt-5 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={salesSeries}>
                    <defs>
                      <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(172 82% 33%)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="hsl(172 82% 33%)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={6} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={30} />
                    <ReTooltip
                      formatter={(value: number, name: string) =>
                        name === 'revenue' ? [`$${value.toFixed(2)}`, 'Revenue'] : [value, 'Vouchers']
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="sales"
                      stroke="hsl(172 82% 33%)"
                      strokeWidth={2}
                      fill="url(#salesFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
                <h3 className="font-display text-base font-bold">Redemption rate</h3>
                <p className="mt-3 font-display text-3xl font-extrabold text-primary">
                  {stats.redemptionRate}%
                </p>
                <Progress className="mt-3 h-2" value={stats.redemptionRate} />
                <p className="mt-2 text-xs text-muted-foreground">
                  {stats.redeemed} of {stats.unitsSold} vouchers redeemed
                </p>
              </div>
              <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
                <h3 className="font-display text-base font-bold">Revenue and payout</h3>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Gross</dt>
                    <dd className="font-semibold">{money(stats.gross)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">
                      Commission ({Math.round(commissionRate * 100)}%)
                    </dt>
                    <dd className="font-semibold">-{money(stats.commission)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2">
                    <dt className="font-semibold">Net payout</dt>
                    <dd className="font-display text-lg font-extrabold text-primary">
                      {money(stats.payout)}
                    </dd>
                  </div>
                </dl>
              </div>
              <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
                <h3 className="inline-flex items-center gap-2 font-display text-base font-bold">
                  <Users className="h-4 w-4 text-primary" />
                  Customers
                </h3>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">New</dt>
                    <dd className="font-semibold">{stats.newCustomers}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Repeat purchases</dt>
                    <dd className="font-semibold">{stats.repeatCustomers}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">
                  Repeat counts buyers who bought more than one of your vouchers.
                </p>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
};

export default MerchantDashboard;
