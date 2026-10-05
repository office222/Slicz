import React, { useMemo, useState } from 'react';
import { Loader2, Upload, X, Plus, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { CATEGORIES } from '@/data/catalog';
import { db } from '@/lib/db';
import { createDeal, updateDeal, type Deal, type Merchant } from '@/lib/dealsApi';
import { money, percentOff, slugify, track } from '@/lib/format';
import { toast } from '@/components/ui/use-toast';

type Props = {
  merchant: Merchant;
  commissionRate: number;
  deal?: Deal | null;
  onSaved: () => void;
  onCancel: () => void;
};

const ListEditor: React.FC<{
  label: string;
  hint: string;
  values: string[];
  onChange: (next: string[]) => void;
}> = ({ label, hint, values, onChange }) => {
  const [draft, setDraft] = useState('');
  const add = () => {
    if (draft.trim()) {
      onChange([...values, draft.trim()]);
      setDraft('');
    }
  };
  return (
    <div>
      <Label>{label}</Label>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      <div className="mt-2 flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a line and press Add"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" variant="outline" onClick={add}>
          <Plus className="h-4 w-4" />
          <span className="ml-1">Add</span>
        </Button>
      </div>
      <ul className="mt-3 space-y-2">
        {values.map((v, i) => (
          <li
            key={`${v}-${i}`}
            className="flex items-start justify-between gap-3 rounded-lg bg-muted/70 px-3 py-2 text-sm"
          >
            <span>{v}</span>
            <button
              type="button"
              aria-label={`Remove ${v}`}
              onClick={() => onChange(values.filter((_, idx) => idx !== i))}
              className="text-muted-foreground transition-colors hover:text-destructive"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const DealBuilder: React.FC<Props> = ({
  merchant,
  commissionRate,
  deal,
  onSaved,
  onCancel,
}) => {
  const [title, setTitle] = useState(deal?.title ?? '');
  const [tagline, setTagline] = useState(deal?.tagline ?? '');
  const [category, setCategory] = useState(deal?.category ?? merchant.category);
  const [description, setDescription] = useState(deal?.description ?? '');
  const [included, setIncluded] = useState<string[]>(deal?.whats_included ?? []);
  const [finePrint, setFinePrint] = useState<string[]>(deal?.fine_print ?? []);
  const [original, setOriginal] = useState(String((deal?.original_price ?? 12000) / 100));
  const [price, setPrice] = useState(String((deal?.deal_price ?? 5900) / 100));
  const [quantity, setQuantity] = useState(String(deal?.quantity_total ?? 200));
  const [startsAt, setStartsAt] = useState(
    (deal?.starts_at ?? new Date().toISOString()).slice(0, 10),
  );
  const [endsAt, setEndsAt] = useState(
    (deal?.ends_at ?? new Date(Date.now() + 14 * 86400000).toISOString()).slice(0, 10),
  );
  const [expiresAt, setExpiresAt] = useState(
    (deal?.expires_at ?? new Date(Date.now() + 180 * 86400000).toISOString()).slice(0, 10),
  );
  const [images, setImages] = useState<string[]>(deal?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState<'draft' | 'pending' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const originalCents = Math.round(Number(original || 0) * 100);
  const priceCents = Math.round(Number(price || 0) * 100);
  const off = percentOff(originalCents, priceCents);
  const payoutPerVoucher = Math.round(priceCents * (1 - commissionRate));
  const projected = useMemo(
    () => payoutPerVoucher * Number(quantity || 0),
    [payoutPerVoucher, quantity],
  );

  const uploadPhoto = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const path = `${merchant.id}/${Date.now()}-${slugify(file.name.replace(/\.[^.]+$/, ''))}`;
      const { error: upErr } = await db.storage.from('deal-photos').upload(path, file);
      if (upErr) throw new Error(upErr.message);
      const { data } = db.storage.from('deal-photos').getPublicUrl(path);
      setImages((prev) => [...prev, data.publicUrl]);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Photo upload failed: ${err.message}. You can paste an image URL instead.`
          : 'Photo upload failed. You can paste an image URL instead.',
      );
    } finally {
      setUploading(false);
    }
  };

  const save = async (status: 'draft' | 'pending') => {
    setSaving(status);
    setError(null);
    try {
      if (!title.trim()) throw new Error('Give your deal a title.');
      if (priceCents >= originalCents) {
        throw new Error('The deal price has to be lower than the everyday price.');
      }
      const payload = {
        merchant_id: merchant.id,
        title: title.trim(),
        category,
        tagline: tagline.trim() || null,
        description: description.trim() || null,
        whats_included: included,
        fine_print: finePrint,
        original_price: originalCents,
        deal_price: priceCents,
        quantity_total: Number(quantity || 0),
        starts_at: new Date(startsAt).toISOString(),
        ends_at: new Date(endsAt).toISOString(),
        expires_at: new Date(expiresAt).toISOString(),
        status,
        images,
        neighborhood: merchant.neighborhood,
      };

      if (deal) {
        await updateDeal(deal.id, payload);
      } else {
        await createDeal({
          ...payload,
          slug: `${slugify(title)}-${Math.random().toString(36).slice(2, 6)}`,
        });
      }

      track('deal_saved', { status, category });
      toast({
        title: status === 'draft' ? 'Draft saved' : 'Submitted for approval',
        description:
          status === 'draft'
            ? 'Your deal is saved privately. Submit it when you are ready.'
            : 'A Saveers reviewer will approve it, usually within a day.',
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this deal.');
    } finally {
      setSaving(null);
    }
  };

  return (
    <form
      className="rounded-2xl bg-card p-6 ring-1 ring-border"
      onSubmit={(e) => {
        e.preventDefault();
        save('pending');
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold">{deal ? 'Edit deal' : 'Build a new deal'}</h2>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <Label htmlFor="deal-title">Deal title</Label>
          <Input
            id="deal-title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="60-Minute Deep Tissue Massage"
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="deal-tagline">Short tagline</Label>
          <Input
            id="deal-tagline"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Licensed therapists, quiet rooms"
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="deal-category">Category</Label>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger id="deal-category" className="mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((c) => (
                <SelectItem key={c.slug} value={c.name}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="lg:col-span-2">
          <Label htmlFor="deal-description">Description</Label>
          <Textarea
            id="deal-description"
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the experience the way you would to a first-time customer."
            className="mt-1.5"
          />
        </div>
      </div>

      <Separator className="my-7" />

      <div className="grid gap-6 lg:grid-cols-2">
        <ListEditor
          label="What's included"
          hint="One line per item — customers scan this list before buying."
          values={included}
          onChange={setIncluded}
        />
        <ListEditor
          label="Fine print"
          hint="Appointments, blackout dates, limits, dine-in vs takeout."
          values={finePrint}
          onChange={setFinePrint}
        />
      </div>

      <Separator className="my-7" />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label htmlFor="deal-original">Everyday price ($)</Label>
          <Input
            id="deal-original"
            type="number"
            min={1}
            step="0.01"
            required
            value={original}
            onChange={(e) => setOriginal(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="deal-price">Deal price ($)</Label>
          <Input
            id="deal-price"
            type="number"
            min={1}
            step="0.01"
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="deal-quantity">Quantity available</Label>
          <Input
            id="deal-quantity"
            type="number"
            min={1}
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div className="rounded-xl bg-primary/5 p-4 ring-1 ring-primary/20">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {off}% off · your payout
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-primary">
            {money(payoutPerVoucher)}
          </p>
          <p className="text-xs text-muted-foreground">
            per voucher after {Math.round(commissionRate * 100)}% commission
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Sell out and you earn <span className="font-semibold">{money(projected)}</span>
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-3">
        <div>
          <Label htmlFor="deal-start">Runs from</Label>
          <Input
            id="deal-start"
            type="date"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="deal-end">Runs until</Label>
          <Input
            id="deal-end"
            type="date"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="deal-expiry">Vouchers expire</Label>
          <Input
            id="deal-expiry"
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="mt-1.5"
          />
        </div>
      </div>

      <Separator className="my-7" />

      <div>
        <Label>Photos</Label>
        <p className="mt-1 text-xs text-muted-foreground">
          The first photo is the one shoppers see in the grid. Landscape shots work best.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          {images.map((img, i) => (
            <div key={`${img}-${i}`} className="relative">
              <img src={img} alt="" className="h-24 w-32 rounded-xl object-cover ring-1 ring-border" />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => setImages(images.filter((_, idx) => idx !== i))}
                className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white text-foreground shadow ring-1 ring-border transition-colors hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <label className="flex h-24 w-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border text-xs font-semibold text-muted-foreground transition-colors hover:border-primary hover:text-primary">
            {uploading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <Upload className="h-5 w-5" />
                Upload
              </>
            )}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) uploadPhoto(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="…or paste an image URL and press Enter"
            onKeyDown={(e) => {
              const target = e.target as HTMLInputElement;
              if (e.key === 'Enter' && target.value.trim()) {
                e.preventDefault();
                setImages((prev) => [...prev, target.value.trim()]);
                target.value = '';
              }
            }}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-5 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="mt-7 flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={saving !== null} className="h-12 rounded-xl px-8">
          {saving === 'pending' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Submit for approval'}
        </Button>
        <Button
          type="button"
          size="lg"
          variant="outline"
          disabled={saving !== null}
          onClick={() => save('draft')}
          className="h-12 rounded-xl"
        >
          {saving === 'draft' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save as draft'}
        </Button>
      </div>
    </form>
  );
};

export default DealBuilder;
