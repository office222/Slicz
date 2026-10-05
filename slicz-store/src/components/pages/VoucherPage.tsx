import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loader2, ShieldQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import VoucherCard from '@/components/site/VoucherCard';
import AuthPanel from '@/components/site/AuthPanel';
import { useShop } from '@/contexts/ShopContext';
import { fetchVoucherByCode, type Voucher } from '@/lib/dealsApi';

export const VoucherPage: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const { user, authReady } = useShop();
  const [voucher, setVoucher] = useState<Voucher | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!authReady) return;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchVoucherByCode(code ?? '')
      .then((row) => {
        if (active) setVoucher(row);
      })
      .catch(() => {
        if (active) setVoucher(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code, user, authReady]);

  if (!authReady || loading) {
    return (
      <div className="flex flex-col items-center px-4 py-28">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-16 sm:px-6">
        <AuthPanel
          title="Sign in to view this voucher"
          description="Vouchers hold personal purchase details, so they open only for the account that bought them. Use the email address from your order."
        />
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Bought as a guest? Open the confirmation link from your order email instead.
        </p>
      </div>
    );
  }

  if (!voucher) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-24 text-center sm:px-6">
        <ShieldQuestion className="mx-auto h-10 w-10 text-muted-foreground" />
        <h1 className="mt-5 font-display text-2xl font-extrabold">Voucher not found</h1>
        <p className="mt-3 text-muted-foreground">
          We could not find voucher <span className="font-mono">{code}</span> on this account. Check
          the code, or open it from the account that made the purchase.
        </p>
        <Button asChild className="mt-7 rounded-full">
          <Link to="/account">Go to my vouchers</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Your voucher</h1>
      <p className="mt-2 text-muted-foreground">
        Show this at the counter. Print it or keep it on your phone — both scan the same.
      </p>
      <div className="mt-7">
        <VoucherCard voucher={voucher} showPrint />
      </div>
      <Button asChild variant="outline" className="mt-8 rounded-full">
        <Link to="/account">Back to my vouchers</Link>
      </Button>
    </div>
  );
};

export default VoucherPage;
