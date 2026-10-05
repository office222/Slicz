import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { timeLeft } from '@/lib/format';

type Props = {
  endsAt: string | null | undefined;
  variant?: 'inline' | 'blocks';
  className?: string;
};

export const Countdown: React.FC<Props> = ({ endsAt, variant = 'inline', className }) => {
  const [left, setLeft] = useState(() => timeLeft(endsAt));

  useEffect(() => {
    setLeft(timeLeft(endsAt));
    const id = window.setInterval(() => setLeft(timeLeft(endsAt)), 1000);
    return () => window.clearInterval(id);
  }, [endsAt]);

  const urgent = left.total > 0 && left.total < 24 * 3600 * 1000;

  if (variant === 'blocks') {
    const blocks = [
      { label: 'days', value: left.days },
      { label: 'hrs', value: left.hours },
      { label: 'min', value: left.minutes },
      { label: 'sec', value: left.seconds },
    ];
    return (
      <div className={cn('flex items-center gap-2', className)}>
        {blocks.map((b) => (
          <div
            key={b.label}
            className="min-w-[3.25rem] rounded-xl bg-white/95 px-2 py-1.5 text-center shadow-sm ring-1 ring-black/5"
          >
            <div className="font-display text-lg font-bold tabular-nums leading-none text-foreground">
              {String(b.value).padStart(2, '0')}
            </div>
            <div className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
              {b.label}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-semibold',
        urgent ? 'text-accent' : 'text-muted-foreground',
        className,
      )}
    >
      <Clock className="h-3.5 w-3.5" />
      {left.total <= 0
        ? 'Deal ended'
        : left.days >= 1
          ? `${left.days}d ${left.hours}h left`
          : `${String(left.hours).padStart(2, '0')}:${String(left.minutes).padStart(2, '0')}:${String(
              left.seconds,
            ).padStart(2, '0')} left`}
    </span>
  );
};

export default Countdown;
