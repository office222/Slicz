import React, { useState } from 'react';
import { Loader2, Store } from 'lucide-react';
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
import { CATEGORIES, CITIES } from '@/data/catalog';
import { db } from '@/lib/db';
import { createMerchant, type Merchant } from '@/lib/dealsApi';
import { slugify, track } from '@/lib/format';

type Props = {
  userId: string;
  email: string;
  onCreated: (merchant: Merchant) => void;
};

export const MerchantOnboarding: React.FC<Props> = ({ userId, email, onCreated }) => {
  const [form, setForm] = useState({
    name: '',
    category: CATEGORIES[0].name,
    phone: '',
    address: '',
    city: CITIES[0],
    neighborhood: '',
    hours: '',
    description: '',
    logo_url: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await createMerchant({
        owner_id: userId,
        name: form.name.trim(),
        slug: `${slugify(form.name)}-${Math.random().toString(36).slice(2, 6)}`,
        category: form.category,
        email,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        city: form.city,
        neighborhood: form.neighborhood.trim() || null,
        hours: form.hours.trim() || null,
        description: form.description.trim() || null,
        logo_url: form.logo_url.trim() || null,
        status: 'pending',
      });

      try {
        await db.rpc('crm_submit_contact', {
          p_email: email,
          p_name: form.name.trim(),
          p_phone: form.phone.trim() || null,
          p_sms_opt_in: false,
          p_source: 'merchant-signup',
          p_metadata: { category: form.category, city: form.city },
        });
      } catch {
        /* the business profile is saved either way */
      }

      track('form_submit', { form: 'merchant-signup', category: form.category });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your business profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-2xl bg-card p-6 ring-1 ring-border sm:p-8">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Store className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">
            Tell us about your business
          </h1>
          <p className="text-sm text-muted-foreground">
            This is what shoppers see on your deal pages. You can change it later.
          </p>
        </div>
      </div>

      <div className="mt-7 grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="m-name">Business name</Label>
          <Input
            id="m-name"
            required
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="m-category">Category</Label>
          <Select value={form.category} onValueChange={(v) => set('category', v)}>
            <SelectTrigger id="m-category" className="mt-1.5">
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
        <div>
          <Label htmlFor="m-phone">Contact phone</Label>
          <Input
            id="m-phone"
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            className="mt-1.5"
            autoComplete="tel"
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="m-address">Street address</Label>
          <Input
            id="m-address"
            value={form.address}
            onChange={(e) => set('address', e.target.value)}
            className="mt-1.5"
            autoComplete="street-address"
          />
        </div>
        <div>
          <Label htmlFor="m-city">City</Label>
          <Select value={form.city} onValueChange={(v) => set('city', v)}>
            <SelectTrigger id="m-city" className="mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CITIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="m-neighborhood">Neighbourhood</Label>
          <Input
            id="m-neighborhood"
            value={form.neighborhood}
            onChange={(e) => set('neighborhood', e.target.value)}
            placeholder="East Austin"
            className="mt-1.5"
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="m-hours">Opening hours</Label>
          <Input
            id="m-hours"
            value={form.hours}
            onChange={(e) => set('hours', e.target.value)}
            placeholder="Tue-Sun 5pm-11pm"
            className="mt-1.5"
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="m-description">About your business</Label>
          <Textarea
            id="m-description"
            rows={4}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="What makes your place worth a visit?"
            className="mt-1.5"
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="m-logo">Logo or hero photo URL</Label>
          <Input
            id="m-logo"
            value={form.logo_url}
            onChange={(e) => set('logo_url', e.target.value)}
            placeholder="https://…"
            className="mt-1.5"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Optional — you can upload deal photos directly in the deal builder.
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-5 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" size="lg" disabled={busy} className="mt-7 h-12 rounded-xl px-8">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create my business profile'}
      </Button>
    </form>
  );
};

export default MerchantOnboarding;
