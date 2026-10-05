import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
};

const LABELS = ['Poor', 'Fair', 'Good', 'Great', 'Outstanding'];

/** Accessible 1-5 star picker: click, arrow keys, and hover preview all work. */
export const StarRatingInput: React.FC<Props> = ({ value, onChange, disabled, id, className }) => {
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      <div
        id={id}
        role="radiogroup"
        aria-label="Star rating"
        className="flex items-center gap-1"
        onMouseLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} star${star === 1 ? '' : 's'} — ${LABELS[star - 1]}`}
            disabled={disabled}
            onClick={() => onChange(star)}
            onMouseEnter={() => setHover(star)}
            onFocus={() => setHover(star)}
            onBlur={() => setHover(0)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault();
                onChange(Math.max(1, (value || 1) - 1));
              }
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                onChange(Math.min(5, (value || 0) + 1));
              }
            }}
            className={cn(
              'rounded-md p-0.5 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
              !disabled && 'hover:scale-110',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            <Star
              className={cn(
                'h-8 w-8 transition-colors',
                star <= shown ? 'fill-amber-400 text-amber-400' : 'fill-transparent text-slate-300',
              )}
            />
          </button>
        ))}
      </div>
      <span
        className={cn(
          'text-sm font-semibold',
          shown ? 'text-foreground' : 'text-muted-foreground',
        )}
        aria-live="polite"
      >
        {shown ? LABELS[shown - 1] : 'Tap a star'}
      </span>
    </div>
  );
};

export default StarRatingInput;
