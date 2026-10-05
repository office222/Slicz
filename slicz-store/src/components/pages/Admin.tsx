import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, ShieldCheck, Check, X, Percent, Store, Receipt, LayoutGrid } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AuthPanel from '@/components/site/AuthPanel';
import MerchantImport from '@/components/admin/MerchantImport';
import ClaimQueue from '@/components/admin/ClaimQueue';
import StagingAdminGate from '@/components/admin/StagingAdminGate';
import { useShop } from '@/contexts/ShopContext';
import {
  claimAdminIfUnclaimed,
  fetchAllMerchants,
  fetchAllOrders,
  fetchCommissionRate,
  fetchPendingDeals,
  isPlatformAdmin,
  saveCommissionRate,
  updateDeal,
  type Deal,
  type Merchant,
  type OrderRow,
} from '@/lib/dealsApi';
import { formatDateTime, money, percentOff } from '@/lib/format';
import { toast } from '@/components/ui/use-toast';

export const Admin: React.FC = () => {
  const { user, authReady, signOut } = useShop();
  const [isAdmin, setIsAdmin] = useState(false);
  const [checking, setChecking] = useState(true);
  const [pending, setPending] = useState<Deal[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [rate, setRate] = useState('30');
  const [savingRate, setSavingRate] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setChecking(false);
      setIsAdmin(false);
      return;
    }
    isPlatformAdmin()
      .then(setIsAdmin)
      .catch(() => setIsAdmin(false))
      .finally(() => setChecking(false));
  }, [user, authReady]);

  const load = useCallback(async () => {
    setLoading(true);
    const [deals, allMerchants, allOrders, commission] = await Promise.all([
      fetchPendingDeals().catch(() => [] as Deal[]),
      fetchAllMerchants().catch(() => [] as Merchant[]),
      fetchAllOrders().catch(() => [] as OrderRow[]),
      fetchCommissionRate().catch(() => 0.3),
    ]);
    setPending(deals);
    setMerchants(allMerchants);
    setOrders(allOrders);
    setRate(String(Math.round(commission * 100)));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin, load]);

  if (!authReady || checking) {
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
          title="Admin sign in"
          description="This area manages merchants, orders and platform settings. Sign in with an account that has been granted admin access."
        />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-24 text-center sm:px-6">
        <ShieldCheck className="mx-auto h-10 w-10 text-muted-foreground" />
        <h1 className="mt-5 font-display text-2xl font-extrabold">Admin access required</h1>
        <p className="mt-3 text-muted-foreground">
          The account <span className="font-semibold text-foreground">{user.email}</span> is not an
          administrator. Access is controlled by the database, not by a shared password.
        </p>
        <Button
          className="mt-6 rounded-full"
          onClick={async () => {
            const claimed = await claimAdminIfUnclaimed().catch(() => false);
            if (claimed) {
              setIsAdmin(true);
              toast({ title: 'Admin access granted', description: 'You are the first admin here.' });
            } else {
              toast({
                title: 'Already claimed',
                description: 'An administrator already exists — ask them to add your account.',
                variant: 'destructive',
              });
            }
          }}
        >
          Claim admin (first user only)
        </Button>
        <Button variant="ghost" className="mt-3 w-full rounded-full" onClick={signOut}>
          Sign out
        </Button>
      </div>
    );
  }

  const decide = async (deal: Deal, status: 'live' | 'rejected') => {
    try {
      await updateDeal(deal.id, { status });
      setPending((prev) => prev.filter((d) => d.id !== deal.id));
      toast({
        title: status === 'live' ? 'Deal approved' : 'Deal rejected',
        description: `${deal.title} is now ${status === 'live' ? 'live on the site' : 'rejected'}.`,
      });
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const submitRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRate(true);
    const numeric = Math.min(Math.max(Number(rate) || 0, 0), 90) / 100;
    try {
      await saveCommissionRate(numeric);
      toast({ title: 'Commission updated', description: `New rate: ${Math.round(numeric * 100)}%.` });
    } catch (err) {
      toast({
        title: 'Could not save',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSavingRate(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            SLICZ admin console
          </h1>
          <p className="mt-2 text-muted-foreground">
            Signed in as {user.email} · protected marketplace management.
          </p>
        </div>
        <Button variant="outline" className="rounded-full" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Refresh'}
        </Button>
      </div>

      <Tabs defaultValue="approvals" className="mt-8">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 rounded-xl bg-muted p-1">
          <TabsTrigger value="approvals" className="rounded-lg">
            Pending approval ({pending.length})
          </TabsTrigger>
          <TabsTrigger value="merchants" className="rounded-lg">
            Merchants ({merchants.length})
          </TabsTrigger>
          <TabsTrigger value="orders" className="rounded-lg">
            Orders
          </TabsTrigger>
          <TabsTrigger value="import" className="rounded-lg">
            Merchant import
          </TabsTrigger>
          <TabsTrigger value="claims" className="rounded-lg">
            Claim requests
          </TabsTrigger>
          <TabsTrigger value="settings" className="rounded-lg">
            Settings
          </TabsTrigger>
          <TabsTrigger value="marketplace" className="rounded-lg">
            Marketplace roadmap
          </TabsTrigger>
        </TabsList>

        <TabsContent value="import" className="mt-6">
          <StagingAdminGate>{(admin) => <MerchantImport adminEmail={admin} />}</StagingAdminGate>
        </TabsContent>

        <TabsContent value="claims" className="mt-6">
          <StagingAdminGate>{(admin) => <ClaimQueue adminEmail={admin} />}</StagingAdminGate>
        </TabsContent>

        <TabsContent value="approvals" className="mt-6 space-y-4">
          {pending.length === 0 && (
            <p className="rounded-2xl bg-card px-6 py-14 text-center text-muted-foreground ring-1 ring-border">
              Nothing waiting for review right now.
            </p>
          )}
          {pending.map((deal) => (
            <div key={deal.id} className="rounded-2xl bg-card p-5 ring-1 ring-border">
              <div className="flex flex-col gap-4 sm:flex-row">
                <img
                  src={deal.images?.[0] ?? ''}
                  alt=""
                  className="h-28 w-full rounded-xl bg-muted object-cover sm:w-44"
                />
                <div className="flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                    {deal.merchants?.name} · {deal.category}
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold">{deal.title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{deal.tagline}</p>
                  <p className="mt-2 text-sm">
                    <span className="font-display text-lg font-bold">{money(deal.deal_price)}</span>{' '}
                    <span className="text-muted-foreground line-through">
                      {money(deal.original_price)}
                    </span>{' '}
                    <span className="font-semibold text-accent">
                      {percentOff(deal.original_price, deal.deal_price)}% off
                    </span>{' '}
                    · {deal.quantity_total} available
                  </p>
                </div>
                <div className="flex shrink-0 gap-2 sm:flex-col">
                  <Button className="rounded-xl" onClick={() => decide(deal, 'live')}>
                    <Check className="mr-1.5 h-4 w-4" />
                    Approve
                  </Button>
                  <Button
                    variant="outline"
                    className="rounded-xl"
                    onClick={() => decide(deal, 'rejected')}
                  >
                    <X className="mr-1.5 h-4 w-4" />
                    Reject
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="merchants" className="mt-6">
          <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-border">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="bg-muted/70 text-left">
                <tr>
                  <th className="px-5 py-3 font-semibold">Business</th>
                  <th className="px-5 py-3 font-semibold">Category</th>
                  <th className="px-5 py-3 font-semibold">City</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Joined</th>
                </tr>
              </thead>
              <tbody>
                {merchants.map((m) => (
                  <tr key={m.id} className="border-t border-border">
                    <td className="px-5 py-3 font-semibold">{m.name}</td>
                    <td className="px-5 py-3 text-muted-foreground">{m.category}</td>
                    <td className="px-5 py-3 text-muted-foreground">{m.city}</td>
                    <td className="px-5 py-3">
                      <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold capitalize text-secondary-foreground">
                        {m.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{formatDateTime(m.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Store className="h-3.5 w-3.5" />
            {merchants.length} businesses on the platform
          </p>
        </TabsContent>

        <TabsContent value="orders" className="mt-6">
          <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-border">
            <table className="w-full min-w-[32rem] text-sm">
              <thead className="bg-muted/70 text-left">
                <tr>
                  <th className="px-5 py-3 font-semibold">Order</th>
                  <th className="px-5 py-3 font-semibold">Buyer</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Placed</th>
                  <th className="px-5 py-3 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-t border-border">
                    <td className="px-5 py-3 font-mono text-xs">{o.id.slice(0, 8)}</td>
                    <td className="px-5 py-3 text-muted-foreground">{o.buyer_email ?? '—'}</td>
                    <td className="px-5 py-3 capitalize">{o.status ?? 'pending'}</td>
                    <td className="px-5 py-3 text-muted-foreground">{formatDateTime(o.created_at)}</td>
                    <td className="px-5 py-3 text-right font-semibold">{money(o.total)}</td>
                  </tr>
                ))}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-muted-foreground">
                      No orders yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Receipt className="h-3.5 w-3.5" />
            Showing the 50 most recent orders
          </p>
        </TabsContent>

        <TabsContent value="settings" className="mt-6">
          <form onSubmit={submitRate} className="max-w-md rounded-2xl bg-card p-6 ring-1 ring-border">
            <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold">
              <Percent className="h-5 w-5 text-primary" />
              Platform commission
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              The share Saveers keeps from each voucher sold. Merchants see their payout calculated
              from this rate in the deal builder.
            </p>
            <div className="mt-5">
              <Label htmlFor="commission-rate">Commission rate (%)</Label>
              <Input
                id="commission-rate"
                type="number"
                min={0}
                max={90}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <Button type="submit" disabled={savingRate} className="mt-5 rounded-xl">
              {savingRate ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save commission rate'}
            </Button>
          </form>
        </TabsContent>

        <TabsContent value="marketplace" className="mt-6">
          <div className="rounded-lg border border-border bg-card p-6">
            <h2 className="inline-flex items-center gap-2 text-lg font-black">
              <LayoutGrid className="h-5 w-5 text-primary" /> Future management areas
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Navigation preparation only. Existing admin security remains unchanged.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {['Sellers', 'Stores', 'Products', 'Orders', 'Coupons', 'Categories', 'Reviews', 'Disputes', 'Refund reserves', 'Featured placements', 'Marketplace ads', 'Photo Studio usage', 'Platform fees'].map((label) => (
                <div key={label} className="rounded-md bg-muted px-4 py-3 text-sm font-bold">{label}</div>
              ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Admin;
