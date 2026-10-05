/**
 * Saveers claim-price pricing — DISPLAY ONLY.
 *
 * Saveers charges the coupon claim price plus the processing fee.
 * The discounted merchant offer price is NEVER part of the Saveers charge; the
 * customer pays it directly to the business at redemption.
 *
 *   processing fee = $0.61 + 4% of the claim price, per coupon
 *
 * The PHP/MySQL server is the only authority on the amount charged. These
 * helpers exist so the cart can show the same wording and amounts before the
 * server quote arrives; every figure is replaced by the server quote at
 * checkout and nothing here can change what is charged.
 */

export const DEFAULT_CLAIM_PRICE_CENTS = 100;
export const PROCESSING_FIXED_CENTS = 61;
export const PROCESSING_PERCENT = 0.04;

export const MERCHANT_PAYMENT_WORDING =
  'Pay the discounted offer price directly to the merchant when you redeem your coupon.';

export function processingFeeCents(claimPriceCents: number, quantity = 1): number {
  const perCoupon = PROCESSING_FIXED_CENTS + Math.round(claimPriceCents * PROCESSING_PERCENT);
  return perCoupon * quantity;
}

export interface ClaimBreakdown {
  couponCount: number;
  claimSubtotalCents: number;
  processingFeeCents: number;
  taxCents: number;
  totalChargedTodayCents: number;
  merchantDueCents: number;
}

export interface ClaimLineInput {
  quantity: number;
  /** Administrator-set claim price. Defaults to the standard $1 coupon. */
  claimPriceCents?: number;
  /** Discounted price paid to the merchant at redemption. */
  offerPriceCents: number;
}

export function localBreakdown(lines: ClaimLineInput[]): ClaimBreakdown {
  let couponCount = 0;
  let claimSubtotalCents = 0;
  let fee = 0;
  let merchantDueCents = 0;

  for (const line of lines) {
    const claim = line.claimPriceCents ?? DEFAULT_CLAIM_PRICE_CENTS;
    couponCount += line.quantity;
    claimSubtotalCents += claim * line.quantity;
    fee += processingFeeCents(claim, line.quantity);
    merchantDueCents += line.offerPriceCents * line.quantity;
  }

  // Tax stays at zero until an administrator explicitly enables it on the server.
  const taxCents = 0;

  return {
    couponCount,
    claimSubtotalCents,
    processingFeeCents: fee,
    taxCents,
    totalChargedTodayCents: claimSubtotalCents + fee + taxCents,
    merchantDueCents,
  };
}
