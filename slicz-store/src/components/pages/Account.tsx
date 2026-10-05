import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, LogOut, Ticket, Heart, Receipt, Settings, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AuthPanel from '@/components/site/AuthPanel';
import VoucherCard from '@/components/site/VoucherCard';
import DealCard from '@/components/site/DealCard';
import { useShop } from '@/contexts/ShopContext';
import {
  fetchDealsByIds,
  fetchMyOrders,
  fetchMyVouchers,
  type Deal,
  type OrderRow,
  type Voucher,
} from '@/lib/dealsApi';
import { db } from '@/lib/db';
import { formatDateTime, money } from '@/lib/format';


export const Account: React.FC = () => {
  const { user, authReady, signOut, savedIds } = useShop();
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [saved, setSaved] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setDisplayName((user.user_metadata?.full_name as string) ?? '');

    Promise.all([
      fetchMyVouchers(user.id).catch(() => [] as Voucher[]),
      fetchMyOrders(user.id).catch(() => [] as OrderRow[]),
    ])
      .then(([v, o]) => {
        if (!active) return;
        setVouchers(v);
        setOrders(o);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (savedIds.length === 0) {
      setSaved([]);
      return;
    }
    fetchDealsByIds(savedIds).then(setSaved).catch(() => setSaved([]));
  }, [savedIds]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSaved(false);
    await db.auth.updateUser({ data: { full_name: displayName } });
    setSavingProfile(false);
    setProfileSaved(true);
  };

  if (!authReady) {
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
          title="Sign in to your account"
          description="Your orders, favorite products and account details live here."
        />
      </div>
    );
  }

  const now = Date.now();
  const active = vouchers.filter(
    (v) => v.status === 'active' && (!v.expires_at || new Date(v.expires_at).getTime() > now),
  );
  const pending = vouchers.filter((v) => v.status === 'pending');
  const redeemed = vouchers.filter((v) => v.status === 'redeemed');
  const expired = vouchers.filter(
    (v) =>
      v.status === 'expired' ||
      (v.status === 'active' && v.expires_at && new Date(v.expires_at).getTime() <= now),
  );

  const EmptyState: React.FC<{ text: string }> = ({ text }) => (
    <div className="rounded-2xl bg-card px-6 py-14 text-center ring-1 ring-border">
      <p className="text-muted-foreground">{text}</p>
      <Button asChild className="mt-5 rounded-full">
        <Link to="/deals">Shop SLICZ</Link>
      </Button>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            My account
          </h1>
          <p className="mt-2 text-muted-foreground">{user.email}</p>
        </div>
        <Button variant="outline" className="rounded-full" onClick={signOut}>
          <LogOut className="mr-1.5 h-4 w-4" />
          Sign out
        </Button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Active coupons', value: active.length + pending.length, icon: Ticket },
          { label: 'Orders placed', value: orders.length, icon: Receipt },
          { label: 'Favorites', value: saved.length, icon: Heart },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl bg-card p-5 ring-1 ring-border">
            <stat.icon className="h-5 w-5 text-primary" />
            <p className="mt-3 font-display text-2xl font-extrabold">{stat.value}</p>
            <p className="text-sm text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </div>

      <Tabs defaultValue="vouchers" className="mt-9">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 rounded-xl bg-muted p-1">
          <TabsTrigger value="vouchers" className="rounded-lg">
            My coupons
          </TabsTrigger>
          <TabsTrigger value="orders" className="rounded-lg">
            Order history
          </TabsTrigger>
          <TabsTrigger value="saved" className="rounded-lg">
            Favorites
          </TabsTrigger>
          <TabsTrigger value="profile" className="rounded-lg">
            Profile
          </TabsTrigger>
        </TabsList>

        <TabsContent value="vouchers" className="mt-6">
          {loading ? (
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" />
          ) : (
            <Tabs defaultValue="active">
              <TabsList className="rounded-xl bg-secondary/70">
                <TabsTrigger value="active" className="rounded-lg">
                  Active ({active.length + pending.length})
                </TabsTrigger>
                <TabsTrigger value="redeemed" className="rounded-lg">
                  Redeemed ({redeemed.length})
                </TabsTrigger>
                <TabsTrigger value="expired" className="rounded-lg">
                  Expired ({expired.length})
                </TabsTrigger>
              </TabsList>
              <TabsContent value="active" className="mt-5 space-y-4">
                {[...pending, ...active].map((v) => (
                  <VoucherCard key={v.id} voucher={v} showPrint />
                ))}
                {active.length + pending.length === 0 && (
                  <EmptyState text="No active coupons yet. Optional product coupons will appear here." />
                )}
              </TabsContent>
              <TabsContent value="redeemed" className="mt-5 space-y-4">
                {redeemed.map((v) => (
                  <VoucherCard key={v.id} voucher={v} />
                ))}
                {redeemed.length === 0 && <EmptyState text="Nothing redeemed yet." />}
              </TabsContent>
              <TabsContent value="expired" className="mt-5 space-y-4">
                {expired.map((v) => (
                  <VoucherCard key={v.id} voucher={v} />
                ))}
                {expired.length === 0 && (
                  <EmptyState text="No expired vouchers — nice work using them in time." />
                )}
              </TabsContent>
            </Tabs>
          )}
        </TabsContent>

        <TabsContent value="orders" className="mt-6">
          <div className="overflow-hidden rounded-2xl bg-card ring-1 ring-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/70 text-left">
                <tr>
                  <th className="px-5 py-3 font-semibold">Order</th>
                  <th className="px-5 py-3 font-semibold">Placed</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Total</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} className="border-t border-border">
                    <td className="px-5 py-3 font-mono text-xs">{order.id.slice(0, 8)}</td>
                    <td className="px-5 py-3 text-muted-foreground">
                      {formatDateTime(order.created_at)}
                    </td>
                    <td className="px-5 py-3">
                      <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold capitalize text-secondary-foreground">
                        {order.status ?? 'pending'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-semibold">{money(order.total)}</td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        to={`/order/${order.id}?email=${encodeURIComponent(user.email ?? '')}`}
                        className="text-sm font-semibold text-primary hover:underline"
                      >
                        View
                      </Link>
                    </td>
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
        </TabsContent>

        <TabsContent value="saved" className="mt-6">
          {saved.length === 0 ? (
            <EmptyState text="Tap the heart on any product to save it for later." />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {saved.map((deal) => (
                <DealCard key={deal.id} deal={deal} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="profile" className="mt-6">
          <form onSubmit={saveProfile} className="max-w-md rounded-2xl bg-card p-6 ring-1 ring-border">
            <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold">
              <Settings className="h-5 w-5 text-primary" />
              Profile settings
            </h2>
            <div className="mt-5">
              <Label htmlFor="profile-name">Display name</Label>
              <Input
                id="profile-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5"
                placeholder="How merchants greet you"
              />
            </div>
            <div className="mt-4">
              <Label htmlFor="profile-email">Email address</Label>
              <Input id="profile-email" value={user.email ?? ''} disabled className="mt-1.5" />
              <p className="mt-1 text-xs text-muted-foreground">
                Vouchers are always sent to this address.
              </p>
            </div>
            <Button type="submit" disabled={savingProfile} className="mt-5 rounded-xl">
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : profileSaved ? (
                <>
                  <Check className="mr-1.5 h-4 w-4" /> Saved
                </>
              ) : (
                'Save changes'
              )}
            </Button>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Account;
