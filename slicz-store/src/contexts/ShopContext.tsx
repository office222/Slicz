import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { db } from '@/lib/db';
import { fetchCommissionRate, fetchSavedDealIds, toggleSavedDeal, type Deal } from '@/lib/dealsApi';
import { SITE } from '@/data/catalog';

export type CartLine = {
  deal_id: string;
  slug: string;
  title: string;
  merchant: string;
  image: string | null;
  unit_price: number;
  original_price: number;
  quantity: number;
  size?: string;
  color?: string;
  personalization?: string;
  coupon_label?: string;
};

type ShopContextValue = {
  city: string;
  setCity: (city: string) => void;
  cart: CartLine[];
  cartCount: number;
  cartSubtotal: number;
  cartSavings: number;
  addToCart: (deal: Deal, quantity: number, options?: Pick<CartLine, 'size' | 'color' | 'personalization' | 'coupon_label'>) => void;
  updateQuantity: (dealId: string, quantity: number) => void;
  removeFromCart: (dealId: string) => void;
  clearCart: () => void;
  session: Session | null;
  user: User | null;
  authReady: boolean;
  savedIds: string[];
  isSaved: (dealId: string) => boolean;
  toggleSaved: (dealId: string) => Promise<void>;
  commissionRate: number;
  signOut: () => Promise<void>;
};

const CART_KEY = 'slicz.cart.v1';
const CITY_KEY = 'slicz.market.v1';

const ShopContext = createContext<ShopContextValue | undefined>(undefined);

const readCart = (): CartLine[] => {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const ShopProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cart, setCart] = useState<CartLine[]>(readCart);
  const [city, setCityState] = useState<string>(() => localStorage.getItem(CITY_KEY) ?? 'Austin');
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [commissionRate, setCommissionRate] = useState(SITE.defaultCommission);

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    let active = true;
    db.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setAuthReady(true);
    });
    const { data: sub } = db.auth.onAuthStateChange((_event, next) => {
      setSession(next ?? null);
      setAuthReady(true);
    });
    fetchCommissionRate().then((rate) => active && setCommissionRate(rate)).catch(() => undefined);
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const user = session?.user ?? null;

  useEffect(() => {
    if (!user) {
      setSavedIds([]);
      return;
    }
    fetchSavedDealIds(user.id).then(setSavedIds).catch(() => setSavedIds([]));
  }, [user]);

  const setCity = useCallback((next: string) => {
    setCityState(next);
    localStorage.setItem(CITY_KEY, next);
  }, []);

  const addToCart = useCallback((deal: Deal, quantity: number, options: Pick<CartLine, 'size' | 'color' | 'personalization' | 'coupon_label'> = {}) => {
    setCart((prev) => {
      const existing = prev.find((line) => line.deal_id === deal.id);
      if (existing) {
        return prev.map((line) =>
          line.deal_id === deal.id
            ? { ...line, quantity: Math.min(line.quantity + quantity, 10) }
            : line,
        );
      }
      return [
        ...prev,
        {
          deal_id: deal.id,
          slug: deal.slug,
          title: deal.title,
          merchant: deal.merchants?.name ?? '',
          image: deal.images?.[0] ?? null,
          unit_price: deal.deal_price,
          original_price: deal.original_price,
          quantity: Math.min(Math.max(quantity, 1), 10),
          ...options,
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((dealId: string, quantity: number) => {
    setCart((prev) =>
      quantity <= 0
        ? prev.filter((line) => line.deal_id !== dealId)
        : prev.map((line) =>
            line.deal_id === dealId ? { ...line, quantity: Math.min(quantity, 10) } : line,
          ),
    );
  }, []);

  const removeFromCart = useCallback((dealId: string) => {
    setCart((prev) => prev.filter((line) => line.deal_id !== dealId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const toggleSaved = useCallback(
    async (dealId: string) => {
      if (!user) return;
      const already = savedIds.includes(dealId);
      setSavedIds((prev) => (already ? prev.filter((id) => id !== dealId) : [...prev, dealId]));
      try {
        await toggleSavedDeal(user.id, dealId, already);
      } catch {
        setSavedIds((prev) => (already ? [...prev, dealId] : prev.filter((id) => id !== dealId)));
      }
    },
    [savedIds, user],
  );

  const signOut = useCallback(async () => {
    await db.auth.signOut();
    setSession(null);
  }, []);

  const value = useMemo<ShopContextValue>(() => {
    const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
    const cartSubtotal = cart.reduce((sum, line) => sum + line.unit_price * line.quantity, 0);
    const cartSavings = cart.reduce(
      (sum, line) => sum + Math.max(line.original_price - line.unit_price, 0) * line.quantity,
      0,
    );
    return {
      city,
      setCity,
      cart,
      cartCount,
      cartSubtotal,
      cartSavings,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      session,
      user,
      authReady,
      savedIds,
      isSaved: (dealId: string) => savedIds.includes(dealId),
      toggleSaved,
      commissionRate,
      signOut,
    };
  }, [
    addToCart,
    authReady,
    cart,
    city,
    clearCart,
    commissionRate,
    removeFromCart,
    savedIds,
    session,
    setCity,
    signOut,
    toggleSaved,
    updateQuantity,
    user,
  ]);

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
};

export const useShop = () => {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop must be used inside ShopProvider');
  return ctx;
};
