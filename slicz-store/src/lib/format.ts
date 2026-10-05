export const money = (cents: number | null | undefined) => {
  const value = (cents ?? 0) / 100;
  return value % 1 === 0
    ? `$${value.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
    : `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/** Always shows cents — used wherever the exact amount charged is displayed. */
export const moneyExact = (cents: number | null | undefined) =>
  `$${((cents ?? 0) / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const percentOff = (original: number, deal: number) => {
  if (!original || original <= 0) return 0;
  return Math.round(((original - deal) / original) * 100);
};

export const savings = (original: number, deal: number) => Math.max(original - deal, 0);

export type TimeLeft = { days: number; hours: number; minutes: number; seconds: number; total: number };

export const timeLeft = (endsAt: string | null | undefined): TimeLeft => {
  const end = endsAt ? new Date(endsAt).getTime() : 0;
  const total = Math.max(end - Date.now(), 0);
  return {
    total,
    days: Math.floor(total / 86400000),
    hours: Math.floor((total / 3600000) % 24),
    minutes: Math.floor((total / 60000) % 60),
    seconds: Math.floor((total / 1000) % 60),
  };
};

export const shortTimeLeft = (endsAt: string | null | undefined) => {
  const t = timeLeft(endsAt);
  if (t.total <= 0) return 'Ended';
  if (t.days >= 1) return `${t.days}d ${t.hours}h left`;
  if (t.hours >= 1) return `${t.hours}h ${t.minutes}m left`;
  return `${t.minutes}m ${t.seconds}s left`;
};

export const formatDate = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : '—';

export const formatDateTime = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : '—';

export const compactNumber = (n: number | null | undefined) =>
  (n ?? 0) >= 1000 ? `${((n ?? 0) / 1000).toFixed(1).replace('.0', '')}k` : String(n ?? 0);

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);

export const track = (event: string, props?: Record<string, string | number | boolean>) => {
  try {
    (window as unknown as { supercool?: { track?: (e: string, p?: unknown) => void } }).supercool?.track?.(
      event,
      props,
    );
  } catch {
    /* analytics must never break the page */
  }
};
