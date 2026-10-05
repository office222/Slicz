import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, MapPin, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { percentOff } from '@/lib/format';
import { assetPath } from '@/lib/assetPath';
import type { Deal } from '@/lib/dealsApi';
import StarRating from '@/components/site/StarRating';
import Countdown from '@/components/site/Countdown';
import DealPriceLine from '@/components/site/DealPriceLine';
import { useShop } from '@/contexts/ShopContext';

type Props = {
  deal: Deal;
  className?: string;
  layout?: 'grid' | 'wide';
};

export const DealCard: React.FC<Props> = ({ deal, className, layout = 'grid' }) => {
  const { isSaved, toggleSaved, user } = useShop();
  const off = percentOff(deal.original_price, deal.deal_price);
  const saved = isSaved(deal.id);
  const remaining = Math.max((deal.quantity_total ?? 0) - (deal.quantity_sold ?? 0), 0);

  return (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl bg-card shadow-[0_2px_14px_-6px_rgba(15,45,55,0.18)] ring-1 ring-border/70 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_38px_-16px_rgba(15,45,55,0.35)]',
        layout === 'wide' && 'sm:flex-row',
        className,
      )}
    >
      <Link
        to={`/deals/${deal.slug}`}
        className={cn(
          'relative block overflow-hidden bg-muted',
          layout === 'wide' ? 'sm:w-72 sm:shrink-0' : '',
        )}
      >
        <img
          src={assetPath(deal.images?.[0] ?? '')}
          alt={`${deal.title} at ${deal.merchants?.name ?? 'local business'}`}
          loading="lazy"
          className={cn(
            'h-52 w-full object-cover transition-transform duration-500 group-hover:scale-105',
            layout === 'wide' && 'sm:h-full sm:min-h-[13rem]',
          )}
        />
        <span className="absolute left-3 top-3 rounded-full bg-accent px-2.5 py-1 font-display text-xs font-bold uppercase tracking-wide text-accent-foreground shadow-sm">
          {off}% off
        </span>
        {deal.ends_at && (
          <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-2.5 py-1 shadow-sm">
            <Countdown endsAt={deal.ends_at} />
          </span>
        )}
      </Link>

      <button
        type="button"
        onClick={() => toggleSaved(deal.id)}
        aria-label={saved ? `Remove ${deal.title} from favourites` : `Save ${deal.title}`}
        title={user ? undefined : 'Sign in to save deals'}
        className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-foreground/70 shadow-sm ring-1 ring-black/5 transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Heart className={cn('h-4 w-4', saved && 'fill-accent text-accent')} />
      </button>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          {deal.merchants?.name ?? deal.category}
        </p>
        <h3 className="mt-1.5 font-display text-base font-bold leading-snug text-foreground">
          <Link to={`/deals/${deal.slug}`} className="hover:text-primary">
            {deal.title}
          </Link>
        </h3>
        {deal.tagline && (
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{deal.tagline}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <StarRating rating={deal.rating} count={deal.review_count} />
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="h-3.5 w-3.5" />
            {deal.neighborhood ?? deal.merchants?.city ?? 'Nearby'}
            {deal.distance_km ? ` · ${Number(deal.distance_km).toFixed(1)} km` : ''}
          </span>
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div className="min-w-0 flex-1">
            <DealPriceLine
              dealPrice={deal.deal_price}
              regularPrice={deal.original_price}
            />
            <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Users className="h-3.5 w-3.5" />
              {(deal.quantity_sold ?? 0).toLocaleString()} bought
              {remaining > 0 && remaining <= 60 ? ` · only ${remaining} left` : ''}
            </p>
          </div>
          <Link
            to={`/deals/${deal.slug}`}
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            View deal
          </Link>
        </div>
      </div>
    </article>
  );
};

export default DealCard;
