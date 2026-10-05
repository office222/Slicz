import React, { useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import Header from '@/components/site/Header';
import Footer from '@/components/site/Footer';
import Home from '@/components/pages/Home';
import Browse from '@/components/pages/Browse';
import SliczProductDetail from '@/components/pages/SliczProductDetail';
import Storefront from '@/components/pages/Storefront';
import SellerDashboardDemo from '@/components/pages/SellerDashboardDemo';
import Cart from '@/components/pages/Cart';
import Checkout from '@/components/pages/Checkout';
import OrderConfirmation from '@/components/pages/OrderConfirmation';
import VoucherPage from '@/components/pages/VoucherPage';
import Account from '@/components/pages/Account';
import Sell from '@/components/pages/Sell';
import MerchantDashboard from '@/components/pages/MerchantDashboard';
import Admin from '@/components/pages/Admin';
import ClaimBusiness from '@/components/pages/ClaimBusiness';
import { About, Contact, FAQ, Privacy, Terms } from '@/components/pages/StaticPages';
import { ShopProvider } from '@/contexts/ShopContext';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
};

const NotFound: React.FC = () => (
  <div className="mx-auto w-full max-w-2xl px-4 py-28 text-center sm:px-6">
    <p className="font-display text-6xl font-extrabold text-primary">404</p>
    <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight">Page not found</h1>
    <p className="mt-3 text-muted-foreground">
      That page is not in this SLICZ prototype, but plenty of original products are.
    </p>
    <Link
      to="/deals"
      className="mt-8 inline-flex rounded-full bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
    >
      Shop SLICZ
    </Link>
  </div>
);

const AppLayout: React.FC = () => {
  return (
    <ShopProvider>
      <div className="flex min-h-screen flex-col bg-background">
        <ScrollToTop />
        <Header />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/deals" element={<Browse />} />
            <Route path="/deals/:slug" element={<SliczProductDetail />} />
            <Route path="/products/:slug" element={<SliczProductDetail />} />
            <Route path="/stores/:slug" element={<Storefront />} />
            <Route path="/dashboard" element={<SellerDashboardDemo />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/order/:orderId" element={<OrderConfirmation />} />
            <Route path="/voucher/:code" element={<VoucherPage />} />
            <Route path="/account" element={<Account />} />
            <Route path="/sell" element={<Sell />} />
            <Route path="/merchant" element={<MerchantDashboard />} />
            <Route path="/merchant/signup" element={<MerchantDashboard />} />
            <Route path="/merchant/redeem" element={<MerchantDashboard initialTab="redeem" />} />
            <Route path="/merchant/analytics" element={<MerchantDashboard initialTab="analytics" />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/claim" element={<ClaimBusiness />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </ShopProvider>
  );
};

export default AppLayout;
