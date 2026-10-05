import React from 'react';
import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = {
  rating: number | null | undefined;
  count?: number | null;
  size?: 'sm' | 'md' | 'lg';
  showNumber?: boolean;
  className?: string;
};

const SIZES = { sm: 'h-3.5 w-3.5', md: 'h-4 w-4', lg: 'h-5 w-5' };

export const StarRating: React.FC<Props> = ({
  rating,
  count,
  size = 'sm',
  showNumber = true,
  className,
}) => {
  const value = Number(rating ?? 0);
  const rounded = Math.round(value * 2) / 2;

  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={cn(
              SIZES[size],
              i <= rounded
                ? 'fill-amber-400 text-amber-400'
                : i - 0.5 === rounded
                  ? 'fill-amber-400/50 text-amber-400'
                  : 'fill-transparent text-slate-300',
            )}
          />
        ))}
      </div>
      {showNumber && (
        <span className="text-xs font-semibold text-foreground/80">{value.toFixed(1)}</span>
      )}
      {typeof count === 'number' && count > 0 && (
        <span className="text-xs text-muted-foreground">({count.toLocaleString()})</span>
      )}
      <span className="sr-only">
        Rated {value.toFixed(1)} out of 5{typeof count === 'number' ? ` from ${count} reviews` : ''}
      </span>
    </div>
  );
};

export default StarRating;
