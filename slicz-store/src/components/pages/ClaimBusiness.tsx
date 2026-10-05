import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/use-toast';
import * as api from '@/lib/stagingApi';
import { normalizePhone } from '@/lib/merchantImport';

const VERIFICATION = [
  ['phone_call', 'Telephone call to the listed business number'],
  ['business_email', 'Email to the business domain address'],
  ['postcard', 'Postcard to the business address'],
  ['documents', 'Business documents'],
  ['in_person', 'In person'],
] as const;

const UNCLAIMED_DISCLOSURE =
  'Unclaimed — business information not yet verified by the owner.';

export const ClaimBusiness: React.FC = () => {
  const [params] = useSearchParams();
  const slug = params.get('listing') ?? params.get('slug') ?? '';

  const [listingName, setListingName] = useState('');
  const [merchantId, setMerchantId] = useState<number | undefined>(undefined);
  const [disclosure, setDisclosure] = useState(UNCLAIMED_DISCLOSURE);

  const [form, setForm] = useState({
    claimant_name: '',
    business_name: '',
    business_phone: '',
    business_email: '',
    claimant_role: '',
    verification_method: 'phone_call',
    explanation: '',
  });
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    api
      .unclaimedListing(slug)
      .then((result) => {
        if (!active) return;
        const listing = result.listing as { id?: number; name?: string };
        setMerchantId(listing?.id);
        setListingName(listing?.name ?? '');
        setDisclosure(result.disclosure ?? UNCLAIMED_DISCLOSURE);
        setForm((f) => ({ ...f, business_name: listing?.name ?? f.business_name }));
      })
      .catch(() => {
        /* the form still works without a pre-filled listing */
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) {
      toast({
        title: 'Please confirm you are authorized to represent the business',
        variant: 'destructive',
      });
      return;
    }
    if (!normalizePhone(form.business_phone)) {
      toast({ title: 'Enter a valid business telephone number', variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      const result = await api.submitClaim({
        ...form,
        merchant_id: merchantId,
        authorization_confirmed: true,
      });
      setReference(result.reference);
    } catch (err) {
      toast({
        title: 'Claim not submitted',
        description: err instanceof Error ? err.message : 'Please try again later.',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  if (reference) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-20 text-center sm:px-6">
        <BadgeCheck className="mx-auto h-12 w-12 text-primary" />
        <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight">Claim submitted</h1>
        <p className="mt-3 text-muted-foreground">
          Your request is pending review. A Saveers administrator will contact you using your
          preferred verification method. Submitting this form does not transfer ownership of the
          listing, and it does not create any coupon or offer.
        </p>
        <p className="mt-4 text-sm text-muted-foreground">
          Your reference: <span className="font-mono">{reference}</span>
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6 lg:py-16">
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
        Claim this business
      </h1>
      <p className="mt-3 text-lg text-muted-foreground">
        {listingName
          ? `Request control of the unclaimed listing for ${listingName}.`
          : 'Request control of an unclaimed Saveers business listing.'}
      </p>
      <p className="mt-4 flex items-start gap-2 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        {disclosure} Claiming a listing does not create a coupon, offer or price — any future offer
        requires your separate written authorization.
      </p>

      <form onSubmit={submit} className="mt-8 space-y-5 rounded-2xl bg-card p-6 ring-1 ring-border">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="claim-name">Your name</Label>
            <Input id="claim-name" required maxLength={160} className="mt-1.5" value={form.claimant_name} onChange={(e) => set('claimant_name')(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="claim-business">Business name</Label>
            <Input id="claim-business" required maxLength={200} className="mt-1.5" value={form.business_name} onChange={(e) => set('business_name')(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="claim-phone">Business telephone</Label>
            <Input id="claim-phone" required maxLength={40} className="mt-1.5" value={form.business_phone} onChange={(e) => set('business_phone')(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="claim-email">Business email address</Label>
            <Input id="claim-email" type="email" required maxLength={255} className="mt-1.5" value={form.business_email} onChange={(e) => set('business_email')(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="claim-role">Your role or relationship</Label>
            <Input id="claim-role" required maxLength={120} placeholder="Owner, manager, authorized agent…" className="mt-1.5" value={form.claimant_role} onChange={(e) => set('claimant_role')(e.target.value)} />
          </div>
          <div>
            <Label>Preferred verification method</Label>
            <Select value={form.verification_method} onValueChange={set('verification_method')}>
              <SelectTrigger className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VERIFICATION.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div>
          <Label htmlFor="claim-note">Anything else we should know? (optional)</Label>
          <Textarea id="claim-note" maxLength={1000} rows={4} className="mt-1.5" value={form.explanation} onChange={(e) => set('explanation')(e.target.value)} />
        </div>

        <label className="flex items-start gap-3 text-sm">
          <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
          <span className="text-muted-foreground">
            I confirm that I am authorized to represent this business and that the information above
            is accurate.
          </span>
        </label>

        <Button type="submit" className="w-full rounded-full" disabled={busy}>
          {busy ? 'Submitting…' : 'Submit claim request'}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Requests are reviewed by a Saveers administrator. Ownership is never granted automatically.
        </p>
      </form>
    </div>
  );
};

export default ClaimBusiness;
