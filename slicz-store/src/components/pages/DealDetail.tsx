import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  MapPin,
  Clock,
  Phone,
  Minus,
  Plus,
  Heart,
  ShieldCheck,
  Ticket,
  Check,
  ChevronLeft,
  Navigation,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import StarRating from '@/components/site/StarRating';
import Countdown from '@/components/site/Countdown';
import DealCard from '@/components/site/DealCard';
import DealReviews from '@/components/site/DealReviews';
import { useShop } from '@/contexts/ShopContext';

import {
  bumpViews,
  fetchDealBySlug,
  fetchDeals,
  fetchReviews,
  type Deal,
  type DealReview,
} from '@/lib/dealsApi';
import { formatDate, money, percentOff, track } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/use-toast';

export const DealDetail: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { addToCart, isSaved, toggleSaved, user } = useShop();

  const [deal, setDeal] = useState<Deal | null>(null);
  const [reviews, setReviews] = useState<DealReview[]>([]);
  const [related, setRelated] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setQuantity(1);
    setActiveImage(0);
    window.scrollTo({ top: 0 });

    fetchDealBySlug(slug ?? '')
      .then((row) => {
        if (!active) return;
        if (!row) {
          setNotFound(true);
          return;
        }
        setDeal(row);
        bumpViews(row.id, row.views ?? 0);
        fetchReviews(row.id).then((r) => active && setReviews(r)).catch(() => undefined);
        fetchDeals({ category: row.category, limit: 5, sort: 'popular' })
          .then((rows) => active && setRelated(rows.filter((d) => d.id !== row.id).slice(0, 3)))
          .catch(() => undefined);
      })
      .catch(() => active && setNotFound(true))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [slug]);

  const remaining = useMemo(
    () => Math.max((deal?.quantity_total ?? 0) - (deal?.quantity_sold ?? 0), 0),
    [deal],
  );

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  if (notFound || !deal) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-24 text-center sm:px-6">
        <h1 className="font-display text-3xl font-extrabold">That deal has gone</h1>
        <p className="mt-3 text-muted-foreground">
          It may have sold out or ended. There are plenty more live right now.
        </p>
        <Button asChild className="mt-7 rounded-full">
          <Link to="/deals">Browse live deals</Link>
        </Button>
      </div>
    );
  }

  const merchant = deal.merchants;
  const off = percentOff(deal.original_price, deal.deal_price);
  const images = deal.images?.length ? deal.images : [''];
  const mapsQuery = encodeURIComponent(
    `${merchant?.name ?? ''} ${merchant?.address ?? ''} ${merchant?.city ?? ''}`.trim(),
  );

  const handleAdd = (goToCart: boolean) => {
    addToCart(deal, quantity);
    track('add_to_cart', {
      product: deal.title,
      price: deal.deal_price / 100,
      quantity,
      category: deal.category,
    });
    if (goToCart) {
      navigate('/cart');
    } else {
      toast({
        title: 'Added to cart',
        description: `${quantity} × ${deal.title}`,
      });
    }
  };

  return (
    <div className="bg-muted/40 pb-16">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <Link
          to={`/deals?category=${deal.category.toLowerCase().replace(/[^a-z]+/g, '-')}`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to {deal.category}
        </Link>

        <div className="mt-5 grid gap-8 lg:grid-cols-[1fr_22rem] xl:grid-cols-[1fr_24rem]">
          {/* LEFT: gallery + content */}
          <div>
            <div className="overflow-hidden rounded-2xl bg-card ring-1 ring-border">
              <div className="relative">
                <img
                  src={images[activeImage]}
                  alt={`${deal.title} — photo ${activeImage + 1}`}
                  className="h-64 w-full object-cover sm:h-96"
                />
                <span className="absolute left-4 top-4 rounded-full bg-accent px-3 py-1.5 font-display text-sm font-bold uppercase tracking-wide text-accent-foreground shadow">
                  {off}% off
                </span>
                <button
                  type="button"
                  onClick={() => toggleSaved(deal.id)}
                  title={user ? undefined : 'Sign in to save deals'}
                  className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-foreground/70 shadow ring-1 ring-black/5 transition-colors hover:text-accent"
                  aria-label={isSaved(deal.id) ? 'Remove from favourites' : 'Save this deal'}
                >
                  <Heart className={cn('h-5 w-5', isSaved(deal.id) && 'fill-accent text-accent')} />
                </button>
              </div>
              {images.length > 1 && (
                <div className="flex gap-3 overflow-x-auto p-3">
                  {images.map((img, i) => (
                    <button
                      key={`${img}-${i}`}
                      type="button"
                      onClick={() => setActiveImage(i)}
                      aria-label={`Show photo ${i + 1}`}
                      className={cn(
                        'h-20 w-28 shrink-0 overflow-hidden rounded-xl ring-2 transition-all',
                        i === activeImage ? 'ring-primary' : 'ring-transparent hover:ring-border',
                      )}
                    >
                      <img src={img} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 rounded-2xl bg-card p-6 ring-1 ring-border">
              <p className="text-sm font-semibold uppercase tracking-wide text-primary">
                {merchant?.name}
              </p>
              <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
                {deal.title}
              </h1>
              {deal.tagline && <p className="mt-2 text-lg text-muted-foreground">{deal.tagline}</p>}

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                <StarRating rating={deal.rating} count={deal.review_count} size="md" />
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" />
                  {deal.neighborhood} · {Number(deal.distance_km ?? 0).toFixed(1)} km away
                </span>
                <span className="font-semibold text-foreground">
                  {(deal.quantity_sold ?? 0).toLocaleString()} bought
                </span>
                <Countdown endsAt={deal.ends_at} />
              </div>

              <Separator className="my-6" />

              <h2 className="font-display text-xl font-bold">The offer</h2>
              <p className="mt-3 leading-relaxed text-foreground/80">{deal.description}</p>

              <h2 className="mt-7 font-display text-xl font-bold">What&apos;s included</h2>
              <ul className="mt-3 space-y-2.5">
                {(deal.whats_included ?? []).map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-foreground/80">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <h2 className="mt-7 font-display text-xl font-bold">The fine print</h2>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                {(deal.fine_print ?? []).map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/60" />
                    <span>{item}</span>
                  </li>
                ))}
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/60" />
                  <span>Promotional value expires {formatDate(deal.expires_at)}.</span>
                </li>
              </ul>
            </div>

            {/* MERCHANT */}
            <div className="mt-6 rounded-2xl bg-card p-6 ring-1 ring-border">
              <h2 className="font-display text-xl font-bold">About {merchant?.name}</h2>
              <p className="mt-3 leading-relaxed text-foreground/80">{merchant?.description}</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="inline-flex items-center gap-2 text-sm font-semibold">
                    <MapPin className="h-4 w-4 text-primary" />
                    Address
                  </p>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {merchant?.address}
                    <br />
                    {merchant?.neighborhood}, {merchant?.city}
                  </p>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                  >
                    <Navigation className="h-4 w-4" />
                    Get directions
                  </a>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="inline-flex items-center gap-2 text-sm font-semibold">
                    <Clock className="h-4 w-4 text-primary" />
                    Hours
                  </p>
                  <p className="mt-1.5 text-sm text-muted-foreground">{merchant?.hours}</p>
                  <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Phone className="h-4 w-4 text-primary" />
                    {merchant?.phone}
                  </p>
                </div>
              </div>
            </div>

            {/* REVIEWS */}
            <DealReviews
              deal={deal}
              reviews={reviews}
              onReviewsChange={setReviews}
              onTotalsChange={({ rating, review_count }) =>
                setDeal((prev) => (prev ? { ...prev, rating, review_count } : prev))
              }
            />

          </div>

          {/* RIGHT: buy box */}
          <aside className="lg:sticky lg:top-32 lg:h-fit">
            <div className="rounded-2xl bg-card p-6 ring-1 ring-border shadow-lg">
              <div className="flex items-baseline gap-3">
                <span className="font-display text-4xl font-extrabold text-foreground">
                  {money(deal.deal_price)}
                </span>
                <span className="text-lg text-muted-foreground line-through">
                  {money(deal.original_price)}
                </span>
              </div>
              <p className="mt-2 inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-sm font-bold text-primary">
                You save {money(deal.original_price - deal.deal_price)} ({off}% off)
              </p>

              <div className="mt-5 space-y-2 text-sm text-muted-foreground">
                <p className="flex items-center justify-between">
                  <span>Bought</span>
                  <span className="font-semibold text-foreground">
                    {(deal.quantity_sold ?? 0).toLocaleString()}
                  </span>
                </p>
                <p className="flex items-center justify-between">
                  <span>Left at this price</span>
                  <span
                    className={cn(
                      'font-semibold',
                      remaining <= 60 ? 'text-accent' : 'text-foreground',
                    )}
                  >
                    {remaining.toLocaleString()}
                  </span>
                </p>
                <p className="flex items-center justify-between">
                  <span>Deal ends</span>
                  <Countdown endsAt={deal.ends_at} />
                </p>
              </div>

              <div className="mt-6">
                <span className="text-sm font-semibold">Quantity</span>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-full ring-1 ring-border transition-colors hover:bg-muted disabled:opacity-40"
                    disabled={quantity <= 1}
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center font-display text-xl font-bold" aria-live="polite">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    aria-label="Increase quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-full ring-1 ring-border transition-colors hover:bg-muted disabled:opacity-40"
                    disabled={quantity >= Math.min(10, remaining || 10)}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <span className="ml-auto text-sm text-muted-foreground">
                    Total{' '}
                    <span className="font-display text-lg font-bold text-foreground">
                      {money(deal.deal_price * quantity)}
                    </span>
                  </span>
                </div>
              </div>

              <Button
                size="lg"
                className="mt-6 h-12 w-full rounded-xl text-base"
                onClick={() => handleAdd(true)}
                disabled={remaining === 0}
              >
                {remaining === 0 ? 'Sold out' : 'Buy now'}
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="mt-2 h-11 w-full rounded-xl"
                onClick={() => handleAdd(false)}
                disabled={remaining === 0}
              >
                Add to cart
              </Button>

              <ul className="mt-5 space-y-2 text-xs text-muted-foreground">
                <li className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Secure checkout, card details never touch our servers
                </li>
                <li className="inline-flex items-center gap-2">
                  <Ticket className="h-4 w-4 text-primary" />
                  Voucher issued the moment payment clears
                </li>
              </ul>
            </div>
          </aside>
        </div>

        {related.length > 0 && (
          <section className="mt-14">
            <h2 className="font-display text-2xl font-extrabold tracking-tight">
              More {deal.category.toLowerCase()} deals
            </h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((d) => (
                <DealCard key={d.id} deal={d} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default DealDetail;
