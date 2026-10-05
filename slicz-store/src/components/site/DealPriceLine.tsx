import React from 'react';
import { DEFAULT_CLAIM_PRICE_CENTS } from '@/lib/claimPricing';
import { money } from '@/lib/format';
import { cn } from '@/lib/utils';

type Props = {
  dealPrice: number | null | undefined;
  regularPrice: number | null | undefined;
  className?: string;
  inverse?: boolean;
};

export const DealPriceLine: React.FC<Props> = ({
  dealPrice,
  regularPrice,
  className,
  inverse = false,
}) => {
  if (typeof dealPrice !== 'number' || !Number.isFinite(dealPrice) || dealPrice <= 0) {
    return (
      <p role="alert" className={cn('text-sm font-semibold text-destructive', className)}>
        Pricing data requires administrator review
      </p>
    );
  }

  const showRegular =
    typeof regularPrice === 'number' &&
    Number.isFinite(regularPrice) &&
    regularPrice > dealPrice;

  return (
    <p
      className={cn(
        'flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm leading-snug',
        inverse ? 'text-primary-foreground/80' : 'text-muted-foreground',
        className,
      )}
      aria-label={`${money(DEFAULT_CLAIM_PRICE_CENTS)} today, ${money(dealPrice)} at merchant${
        showRegular ? `, regular price ${money(regularPrice)}` : ''
      }`}
    >
      <strong className={cn('font-display text-base font-extrabold', inverse ? 'text-primary-foreground' : 'text-foreground')}>
        {money(DEFAULT_CLAIM_PRICE_CENTS)} today
      </strong>
      <strong className={cn('font-display text-base font-extrabold', inverse ? 'text-primary-foreground' : 'text-foreground')}>
        {money(dealPrice)} at merchant
      </strong>
      {showRegular && (
        <span
          title="Regular price"
          className={cn(
            'relative inline-block px-0.5 text-sm font-medium',
            inverse ? 'text-primary-foreground/75' : 'text-muted-foreground',
            'after:absolute after:left-0 after:top-1/2 after:h-0.5 after:w-full after:-translate-y-1/2 after:bg-destructive',
          )}
        >
          <span className="sr-only">Regular price </span>
          {money(regularPrice)}
        </span>
      )}
    </p>
  );
};

export default DealPriceLine;