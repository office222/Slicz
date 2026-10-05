import { db } from '@/lib/db';
import { invokeFn } from '@/lib/invoke';
import {
  deleteRows,
  eq,
  gte,
  ilike,
  inList,
  insertRows,
  lte,
  selectOne,
  selectRows,
  updateRows,
  upsertRow,
  type Filter,
} from '@/lib/rest';


export type Merchant = {
  id: string;
  owner_id: string | null;
  name: string;
  slug: string;
  category: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  neighborhood: string | null;
  description: string | null;
  logo_url: string | null;
  hours: string | null;
  status: string;
  rating: number | null;
  review_count: number | null;
  created_at: string;
};

export type Deal = {
  id: string;
  merchant_id: string;
  title: string;
  slug: string;
  category: string;
  tagline: string | null;
  description: string | null;
  whats_included: string[] | null;
  fine_print: string[] | null;
  original_price: number;
  deal_price: number;
  quantity_total: number;
  quantity_sold: number;
  starts_at: string | null;
  ends_at: string | null;
  expires_at: string | null;
  status: string;
  images: string[] | null;
  neighborhood: string | null;
  distance_km: number | null;
  rating: number | null;
  review_count: number | null;
  views: number | null;
  featured: boolean | null;
  created_at: string;
  merchants?: Merchant | null;
};

export type DealReview = {
  id: string;
  deal_id: string;
  user_id: string | null;
  author_name: string;
  rating: number;
  body: string | null;
  verified: boolean | null;
  created_at: string;
  updated_at?: string | null;
};


export type Voucher = {
  id: string;
  code: string;
  order_id: string | null;
  deal_id: string | null;
  merchant_id: string | null;
  deal_title: string | null;
  merchant_name: string | null;
  buyer_name: string | null;
  buyer_email: string | null;
  paid_cents: number;
  /** Processing fee Saveers charged for this coupon, when known. */
  processing_fee_cents?: number | null;
  /** Discounted offer price paid directly to the merchant at redemption. */
  merchant_due_cents?: number | null;
  status: string;
  expires_at: string | null;
  redeemed_at: string | null;
  created_at: string;
};

export type OrderRow = {
  id: string;
  status: string | null;
  total: number;
  buyer_email: string | null;
  created_at: string;
};

const DEAL_SELECT = '*,merchants(*)';

export type DealFilters = {
  category?: string | null;
  search?: string | null;
  maxPrice?: number | null;
  maxDistance?: number | null;
  minRating?: number | null;
  sort?: string | null;
  limit?: number;
};

const SORTS: Record<string, { column: string; ascending: boolean }> = {
  ending: { column: 'ends_at', ascending: true },
  'price-low': { column: 'deal_price', ascending: true },
  'price-high': { column: 'deal_price', ascending: false },
  newest: { column: 'created_at', ascending: false },
  rating: { column: 'rating', ascending: false },
  popular: { column: 'quantity_sold', ascending: false },
};

/** Orders a merged result set the same way the database would have. */
function sortDeals(rows: Deal[], order: { column: string; ascending: boolean }) {
  const get = (row: Deal) => (row as unknown as Record<string, unknown>)[order.column];
  return [...rows].sort((a, b) => {
    const av = get(a);
    const bv = get(b);
    if (av === bv) return 0;
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    const cmp = av < bv ? -1 : 1;
    return order.ascending ? cmp : -cmp;
  });
}

export async function fetchDeals(filters: DealFilters = {}): Promise<Deal[]> {
  const where: Filter[] = [eq('status', 'live')];
  if (filters.category) where.push(eq('category', filters.category));
  if (filters.maxPrice) where.push(lte('deal_price', filters.maxPrice));
  if (filters.maxDistance) where.push(lte('distance_km', filters.maxDistance));
  if (filters.minRating) where.push(gte('rating', filters.minRating));

  const order = SORTS[filters.sort ?? 'popular'] ?? SORTS.popular;

  // Strip characters that would break the REST filter grammar, then collapse
  // stray whitespace so " Sushi  House " behaves like "Sushi House".
  const term = filters.search
    ? filters.search.replace(/[(),*%]/g, ' ').replace(/\s+/g, ' ').trim()
    : '';

  if (!term) {
    return selectRows<Deal>('deals', {
      select: DEAL_SELECT,
      filters: where,
      order,
      limit: filters.limit,
    });
  }

  // The REST host only honours literal `%` wildcards for ilike, not `*`.
  const like = `%${term}%`;
  const or = [
    `title.ilike.${like}`,
    `tagline.ilike.${like}`,
    `description.ilike.${like}`,
    `category.ilike.${like}`,
    `neighborhood.ilike.${like}`,
  ].join(',');

  // Deals only carry merchant_id, so store-name matches are resolved through a
  // read-only lookup of the public merchant name.
  const merchantMatches = await selectRows<{ id: string }>('merchants', {
    select: 'id',
    filters: [ilike('name', term)],
  }).catch(() => [] as { id: string }[]);

  const [byDealFields, byMerchant] = await Promise.all([
    selectRows<Deal>('deals', { select: DEAL_SELECT, filters: where, or, order }),
    merchantMatches.length
      ? selectRows<Deal>('deals', {
          select: DEAL_SELECT,
          filters: [...where, inList('merchant_id', merchantMatches.map((m) => m.id))],
          order,
        })
      : Promise.resolve([] as Deal[]),
  ]);

  const byId = new Map<string, Deal>();
  for (const deal of [...byDealFields, ...byMerchant]) byId.set(deal.id, deal);
  const merged = sortDeals([...byId.values()], order);
  return filters.limit ? merged.slice(0, filters.limit) : merged;
}

export const fetchDealBySlug = (slug: string) =>
  selectOne<Deal>('deals', { select: DEAL_SELECT, filters: [eq('slug', slug)] });

export const fetchDealsByIds = (ids: string[]) =>
  ids.length === 0
    ? Promise.resolve([] as Deal[])
    : selectRows<Deal>('deals', { select: DEAL_SELECT, filters: [inList('id', ids)] });

export const fetchReviews = (dealId: string) =>
  selectRows<DealReview>('deal_reviews', {
    filters: [eq('deal_id', dealId)],
    order: { column: 'created_at', ascending: false },
  });

export type ReviewEligibility = {
  eligible: boolean;
  signedIn: boolean;
  awaitingPayment: boolean;
  review: DealReview | null;
};

/**
 * Asks the server whether the signed-in visitor holds a paid voucher for this
 * deal, and returns the review they already left (if any).
 */
export async function checkReviewEligibility(dealId: string): Promise<ReviewEligibility> {
  try {
    const data = await invokeFn<{
      eligible?: boolean;
      signed_in?: boolean;
      awaiting_payment?: boolean;
      review?: DealReview | null;
    }>('submit-review', { deal_id: dealId, mode: 'check' });
    return {
      eligible: Boolean(data?.eligible),
      signedIn: Boolean(data?.signed_in),
      awaitingPayment: Boolean(data?.awaiting_payment),
      review: data?.review ?? null,
    };
  } catch {
    return { eligible: false, signedIn: false, awaitingPayment: false, review: null };
  }
}

export type ReviewSubmission = {
  review: DealReview;
  rating: number | null;
  review_count: number | null;
  updated: boolean;
};

/**
 * Writes (or replaces) the signed-in buyer's review. The server re-checks the
 * purchase, and a database trigger recalculates the deal's average rating and
 * review count on every write.
 */
export async function submitDealReview(input: {
  dealId: string;
  rating: number;
  body: string;
  authorName: string;
}): Promise<ReviewSubmission> {
  const data = await invokeFn<{
    review?: DealReview;
    rating?: number | null;
    review_count?: number | null;
    updated?: boolean;
  }>('submit-review', {
    deal_id: input.dealId,
    mode: 'submit',
    rating: input.rating,
    body: input.body,
    author_name: input.authorName,
  });
  if (!data?.review) throw new Error('Your review could not be saved. Please try again.');
  return {
    review: data.review,
    rating: data.rating ?? null,
    review_count: data.review_count ?? null,
    updated: Boolean(data.updated),
  };
}



export async function bumpViews(dealId: string, current: number) {
  try {
    await updateRows('deals', [eq('id', dealId)], { views: (current ?? 0) + 1 });
  } catch {
    /* view counting is best-effort and must never block the page */
  }
}

export const fetchMerchantForUser = (userId: string) =>
  selectOne<Merchant>('merchants', {
    filters: [eq('owner_id', userId)],
    order: { column: 'created_at', ascending: true },
  });

export const fetchMerchantDeals = (merchantId: string) =>
  selectRows<Deal>('deals', {
    filters: [eq('merchant_id', merchantId)],
    order: { column: 'created_at', ascending: false },
  });

export const fetchMerchantVouchers = (merchantId: string) =>
  selectRows<Voucher>('vouchers', {
    filters: [eq('merchant_id', merchantId)],
    order: { column: 'created_at', ascending: false },
  });

export const fetchMyVouchers = (userId: string) =>
  selectRows<Voucher>('vouchers', {
    filters: [eq('buyer_user_id', userId)],
    order: { column: 'created_at', ascending: false },
  });

export const fetchMyOrders = (userId: string) =>
  selectRows<OrderRow>('ecom_orders', {
    select: 'id,status,total,buyer_email,created_at',
    filters: [eq('buyer_user_id', userId)],
    order: { column: 'created_at', ascending: false },
  });

export const fetchVoucherByCode = (code: string) =>
  selectOne<Voucher>('vouchers', { filters: [eq('code', code.toUpperCase())] });

export async function fetchCommissionRate(): Promise<number> {
  try {
    const row = await selectOne<{ value: { rate?: number } }>('platform_settings', {
      filters: [eq('key', 'commission')],
    });
    const rate = row?.value?.rate;
    return typeof rate === 'number' ? rate : 0.3;
  } catch {
    return 0.3;
  }
}

export async function saveCommissionRate(rate: number) {
  await upsertRow('platform_settings', {
    key: 'commission',
    value: { rate },
    updated_at: new Date().toISOString(),
  }, 'key');
}

export async function fetchSavedDealIds(userId: string): Promise<string[]> {
  try {
    const rows = await selectRows<{ deal_id: string }>('saved_deals', {
      select: 'deal_id',
      filters: [eq('user_id', userId)],
    });
    return rows.map((r) => r.deal_id);
  } catch {
    return [];
  }
}

export async function toggleSavedDeal(userId: string, dealId: string, saved: boolean) {
  if (saved) {
    await deleteRows('saved_deals', [eq('user_id', userId), eq('deal_id', dealId)]);
  } else {
    await insertRows('saved_deals', { user_id: userId, deal_id: dealId });
  }
}

/* ---------- merchant + admin writes ---------- */

export const createMerchant = (payload: Record<string, unknown>) =>
  insertRows<Merchant>('merchants', payload).then((rows) => rows[0]);

export const createDeal = (payload: Record<string, unknown>) => insertRows<Deal>('deals', payload);

export const updateDeal = (dealId: string, payload: Record<string, unknown>) =>
  updateRows<Deal>('deals', [eq('id', dealId)], payload);

export const fetchPendingDeals = () =>
  selectRows<Deal>('deals', {
    select: DEAL_SELECT,
    filters: [eq('status', 'pending')],
    order: { column: 'created_at', ascending: true },
  });

export const fetchAllMerchants = () =>
  selectRows<Merchant>('merchants', { order: { column: 'created_at', ascending: false } });

export const fetchAllOrders = () =>
  selectRows<OrderRow>('ecom_orders', {
    select: 'id,status,total,buyer_email,created_at',
    order: { column: 'created_at', ascending: false },
    limit: 50,
  });

export async function isPlatformAdmin(): Promise<boolean> {
  const { data } = await db.rpc('is_platform_admin');
  return Boolean(data);
}

export async function claimAdminIfUnclaimed(): Promise<boolean> {
  const { data } = await db.rpc('claim_admin_if_unclaimed');
  return Boolean(data);
}
