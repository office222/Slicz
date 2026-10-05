import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Loader2, Lock, MessageSquarePlus, PencilLine, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import StarRating from '@/components/site/StarRating';
import StarRatingInput from '@/components/site/StarRatingInput';
import { useShop } from '@/contexts/ShopContext';
import {
  checkReviewEligibility,
  submitDealReview,
  type Deal,
  type DealReview,
} from '@/lib/dealsApi';
import { formatDate, track } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/use-toast';

type Props = {
  deal: Deal;
  reviews: DealReview[];
  onReviewsChange: (reviews: DealReview[]) => void;
  onTotalsChange: (totals: { rating: number | null; review_count: number | null }) => void;
};

const defaultName = (email: string | null | undefined, fullName: string | null | undefined) => {
  if (fullName && fullName.trim()) return fullName.trim();
  const handle = (email ?? '').split('@')[0] ?? '';
  if (!handle) return '';
  const pretty = handle.replace(/[._-]+/g, ' ').replace(/\d+/g, '').trim();
  if (!pretty) return '';
  return pretty
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
};

export const DealReviews: React.FC<Props> = ({
  deal,
  reviews,
  onReviewsChange,
  onTotalsChange,
}) => {
  const { user, authReady } = useShop();

  const [eligible, setEligible] = useState(false);
  const [awaitingPayment, setAwaitingPayment] = useState(false);
  const [existingReview, setExistingReview] = useState<DealReview | null>(null);
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(4);

  const mine = useMemo(() => {
    if (!user) return null;
    return reviews.find((r) => r.user_id === user.id) ?? existingReview;
  }, [reviews, user, existingReview]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setEligible(false);
      setExistingReview(null);
      setAwaitingPayment(false);
      return;
    }
    setChecking(true);
    checkReviewEligibility(deal.id)
      .then((result) => {
        if (!active) return;
        setEligible(result.eligible);
        setAwaitingPayment(result.awaitingPayment);
        setExistingReview(result.review);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [deal.id, user]);

  useEffect(() => {
    setName(
      mine?.author_name ??
        defaultName(user?.email, (user?.user_metadata?.full_name as string) ?? null),
    );
    setRating(mine?.rating ?? 0);
    setBody(mine?.body ?? '');
  }, [mine, user]);

  useEffect(() => {
    setVisible(4);
  }, [deal.id]);

  const breakdown = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    reviews.forEach((r) => {
      const idx = Math.min(Math.max(Math.round(r.rating), 1), 5) - 1;
      counts[idx] += 1;
    });
    return counts;
  }, [reviews]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) {
      setError('Pick a star rating first.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await submitDealReview({
        dealId: deal.id,
        rating,
        body,
        authorName: name,
      });
      const saved = result.review;
      onReviewsChange([saved, ...reviews.filter((r) => r.id !== saved.id)]);
      onTotalsChange({ rating: result.rating, review_count: result.review_count });
      setExistingReview(saved);
      setOpen(false);
      track('review_submitted', {
        deal: deal.title,
        rating,
        category: deal.category,
        updated: result.updated,
      });
      toast({
        title: result.updated ? 'Review updated' : 'Thanks for your review',
        description: 'Your rating is now part of this deal’s average.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your review could not be saved.');
    } finally {
      setSubmitting(false);
    }
  };

  const average = Number(deal.rating ?? 0);
  const total = deal.review_count ?? 0;

  const formPanel = (
    <form
      onSubmit={submit}
      className="mt-5 rounded-xl bg-muted/50 p-5 ring-1 ring-border"
      aria-label={mine ? 'Update your review' : 'Write a review'}
    >
      <div>
        <Label htmlFor="review-rating" className="text-sm font-semibold">
          Your rating
        </Label>
        <StarRatingInput
          id="review-rating"
          value={rating}
          onChange={setRating}
          disabled={submitting}
          className="mt-2"
        />
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="review-name">Display name</Label>
          <Input
            id="review-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="How your name appears"
            maxLength={60}
            className="mt-1.5"
            disabled={submitting}
          />
        </div>
        <div className="flex items-end">
          <p className="text-xs text-muted-foreground">
            Posted as a verified buyer. You can edit your review at any time.
          </p>
        </div>
      </div>

      <div className="mt-4">
        <Label htmlFor="review-body">Your review</Label>
        <Textarea
          id="review-body"
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, 1200))}
          rows={4}
          className="mt-1.5"
          placeholder="How was the booking, the staff, the value? Specifics help the next buyer."
          disabled={submitting}
        />
        <p className="mt-1 text-right text-xs text-muted-foreground">{body.length}/1200</p>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" disabled={submitting} className="rounded-xl">
          {submitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : mine ? (
            'Update review'
          ) : (
            'Publish review'
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="rounded-xl"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          disabled={submitting}
        >
          Cancel
        </Button>
      </div>
    </form>
  );

  return (
    <div className="mt-6 rounded-2xl bg-card p-6 ring-1 ring-border">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold">Customer reviews</h2>
        <StarRating rating={deal.rating} count={deal.review_count} size="md" />
      </div>

      <div className="mt-5 grid gap-6 rounded-xl bg-muted/40 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="text-center sm:pr-6">
          <p className="font-display text-5xl font-extrabold leading-none">
            {average ? average.toFixed(1) : '—'}
          </p>
          <StarRating
            rating={deal.rating}
            showNumber={false}
            size="md"
            className="mt-2 justify-center"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {total.toLocaleString()} {total === 1 ? 'rating' : 'ratings'}
          </p>
        </div>
        <div className="space-y-1.5">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = breakdown[star - 1];
            const pct = reviews.length ? Math.round((count / reviews.length) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-3 text-xs">
                <span className="inline-flex w-10 items-center gap-1 font-semibold text-foreground/80">
                  {star}
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                </span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-border">
                  <span
                    className="block h-full rounded-full bg-amber-400 transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span className="w-8 text-right text-muted-foreground">{count}</span>
              </div>
            );
          })}
          <p className="pt-1 text-xs text-muted-foreground">
            Breakdown of the {reviews.length} written{' '}
            {reviews.length === 1 ? 'review' : 'reviews'} on this page.
          </p>
        </div>
      </div>

      <div className="mt-6">
        {!authReady ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Checking your purchases…
          </div>
        ) : !user ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-5 py-4">
            <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <Lock className="h-4 w-4 text-primary" />
              Reviews come from verified buyers only. Sign in to add yours.
            </p>
            <Button asChild variant="outline" className="rounded-full">
              <Link to="/account">Sign in</Link>
            </Button>
          </div>
        ) : checking ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Checking your purchases…
          </div>
        ) : !eligible ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-5 py-4">
            <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <BadgeCheck className="h-4 w-4 text-primary" />
              {awaitingPayment
                ? 'Your voucher for this deal is not active yet. The review box opens once payment clears.'
                : 'Only people who bought this deal can review it. Buy a voucher and your review box unlocks here.'}
            </p>
          </div>
        ) : open ? (
          formPanel
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary/5 px-5 py-4 ring-1 ring-primary/15">
            <p className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
              <BadgeCheck className="h-4 w-4 text-primary" />
              {mine
                ? `You rated this ${mine.rating} out of 5.`
                : 'You bought this deal — how did it go?'}
            </p>
            <Button onClick={() => setOpen(true)} className="rounded-full">
              {mine ? (
                <>
                  <PencilLine className="mr-1.5 h-4 w-4" />
                  Edit your review
                </>
              ) : (
                <>
                  <MessageSquarePlus className="mr-1.5 h-4 w-4" />
                  Write a review
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      <Separator className="my-6" />

      <ul className="space-y-5">
        {reviews.slice(0, visible).map((review) => (
          <li
            key={review.id}
            className={cn(
              'rounded-xl p-4 transition-colors',
              user && review.user_id === user.id
                ? 'bg-primary/5 ring-1 ring-primary/20'
                : 'bg-muted/50',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex flex-wrap items-center gap-2 font-semibold text-foreground">
                {review.author_name}
                {review.verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Verified buyer
                  </span>
                )}
                {user && review.user_id === user.id && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                    Your review
                  </span>
                )}
              </p>
              <span className="text-xs text-muted-foreground">{formatDate(review.created_at)}</span>
            </div>
            <StarRating rating={review.rating} showNumber={false} className="mt-1.5" />
            {review.body && (
              <p className="mt-2 text-sm leading-relaxed text-foreground/80">{review.body}</p>
            )}
          </li>
        ))}
        {reviews.length === 0 && (
          <li className="text-sm text-muted-foreground">
            No written reviews yet — buy this deal and you can be the first to tell everyone how it
            went.
          </li>
        )}
      </ul>

      {reviews.length > visible && (
        <Button
          variant="outline"
          className="mt-5 w-full rounded-xl"
          onClick={() => setVisible((v) => v + 6)}
        >
          Show more reviews ({reviews.length - visible} more)
        </Button>
      )}
    </div>
  );
};

export default DealReviews;
