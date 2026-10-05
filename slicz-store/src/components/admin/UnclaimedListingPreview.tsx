import React from 'react';
import { Link } from 'react-router-dom';
import { BadgeAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CATEGORY_LABELS, formatPhone, type GenericCategory } from '@/lib/merchantImport';
import { assetPath } from '@/lib/assetPath';

export interface UnclaimedListing {
  id?: string;
  business_name: string;
  category: GenericCategory;
  street_address: string;
  city: string;
  state: string;
  zip: string;
  phone: string | null;
  website: string | null;
  hours: string | null;
  image_path: string;
}

/**
 * Exactly how an imported, administrator-approved listing appears in public.
 * It never implies the business has joined Saveers, approved Saveers or offered
 * a coupon, and it never shows an image taken from the merchant.
 */
export const UnclaimedListingPreview: React.FC<{ listing: UnclaimedListing }> = ({ listing }) => (
  <div className="overflow-hidden rounded-2xl bg-card ring-1 ring-border">
    <img
      src={assetPath(listing.image_path)}
      alt=""
      className="h-36 w-full bg-muted object-cover"
      loading="lazy"
    />
    <div className="p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">
        {CATEGORY_LABELS[listing.category]}
      </p>
      <h3 className="mt-1 font-display text-lg font-bold">{listing.business_name}</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {listing.street_address}, {listing.city}, {listing.state} {listing.zip}
      </p>
      {listing.phone && (
        <p className="text-sm text-muted-foreground">{formatPhone(listing.phone)}</p>
      )}
      {listing.website && (
        <p className="truncate text-sm text-muted-foreground">{listing.website}</p>
      )}
      {listing.hours && <p className="mt-1 text-xs text-muted-foreground">{listing.hours}</p>}

      <p className="mt-4 flex items-start gap-2 rounded-xl bg-muted px-3 py-2 text-xs font-semibold text-muted-foreground">
        <BadgeAlert className="mt-0.5 h-4 w-4 shrink-0" />
        Unclaimed — business information not yet verified by the owner.
      </p>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Generic Saveers category image — not supplied by the merchant. No offer or coupon is
        available for this listing.
      </p>

      <Button asChild className="mt-4 w-full rounded-full">
        <Link to={`/claim${listing.id ? `?listing=${listing.id}` : ''}`}>Claim This Business</Link>
      </Button>
    </div>
  </div>
);

export default UnclaimedListingPreview;
