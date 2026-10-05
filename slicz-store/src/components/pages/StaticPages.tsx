import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Mail, MapPin, Phone, Check, Store, Users, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { FAQS, SITE } from '@/data/catalog';
import { db } from '@/lib/db';
import { track } from '@/lib/format';

const PageShell: React.FC<{
  title: string;
  intro: string;
  children: React.ReactNode;
  wide?: boolean;
}> = ({ title, intro, children, wide }) => (
  <div className={`mx-auto w-full ${wide ? 'max-w-5xl' : 'max-w-3xl'} px-4 py-12 sm:px-6 lg:py-16`}>
    <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
    <p className="mt-3 text-lg text-muted-foreground">{intro}</p>
    <div className="mt-10">{children}</div>
  </div>
);

const Prose: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="space-y-6 text-foreground/80 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-foreground [&_li]:ml-5 [&_li]:list-disc [&_p]:leading-relaxed">
    {children}
  </div>
);

export const About: React.FC = () => (
  <PageShell
    title="About Saveers"
    intro={`${SITE.tagline} We connect people who want to try something new with the local businesses that have space to fill.`}
    wide
  >
    <div className="grid gap-6 sm:grid-cols-3">
      {[
        {
          icon: Sparkles,
          title: 'Curated, not scraped',
          body: 'Every offer is reviewed before it goes live. If we would not send a friend, it does not get published.',
        },
        {
          icon: Store,
          title: 'Built for local',
          body: 'Independent restaurants, studios and salons — the places that make a neighbourhood worth living in.',
        },
        {
          icon: Users,
          title: 'Fair to both sides',
          body: 'Buyers get a genuine discount, merchants get customers who come back. A deal that only works once is not a deal.',
        },
      ].map((item) => (
        <div key={item.title} className="rounded-2xl bg-card p-6 ring-1 ring-border">
          <item.icon className="h-6 w-6 text-primary" />
          <h2 className="mt-4 font-display text-lg font-bold">{item.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
        </div>
      ))}
    </div>

    <div className="mt-10">
      <Prose>
        <h2>Why we exist</h2>
        <p>
          Discount marketplaces earned a reputation for racing to the bottom: forgettable offers,
          businesses losing money, buyers treated like coupon clippers. Saveers is built on the
          opposite idea. A great local deal should feel like an invitation to somewhere you have been
          meaning to try, at a price that makes it easy to say yes this week rather than one day.
        </p>
        <h2>How we pick deals</h2>
        <p>
          Merchants publish their own offers and set their own terms. Before an offer goes live our
          team checks that the discount is real against everyday pricing, that the fine print is
          honest about appointments and blackout dates, and that the business can actually handle the
          volume it is signing up for.
        </p>
        <h2>Where we operate</h2>
        <p>
          Saveers is rolled out city by city so that each market has enough depth to be worth
          browsing daily. Pick your city from the selector in the header — if we are not live near you
          yet, join the daily alerts and you will be the first to know.
        </p>
      </Prose>
    </div>

    <div className="mt-10 rounded-2xl bg-secondary/60 p-6 text-sm text-secondary-foreground">
      Company details such as the registered business name, address and support contact are not filled
      in yet — add them on the Contact page and in the footer when you have them.
    </div>
  </PageShell>
);

export const Contact: React.FC = () => {
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('loading');
    setError(null);
    try {
      const { error: rpcError } = await db.rpc('crm_submit_contact', {
        p_email: form.email.trim().toLowerCase(),
        p_name: form.name.trim() || null,
        p_phone: null,
        p_sms_opt_in: false,
        p_source: 'contact-page',
        p_metadata: { message: form.message.trim() },
      });
      if (rpcError) throw new Error(rpcError.message);
      track('form_submit', { form: 'contact' });
      setState('done');
    } catch (err) {
      setState('idle');
      setError(err instanceof Error ? err.message : 'Message could not be sent.');
    }
  };

  return (
    <PageShell
      title="Contact Saveers"
      intro="Question about a voucher, a business you want to see listed, or a partnership? Send it here and a human will read it."
      wide
    >
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        {state === 'done' ? (
          <div className="rounded-2xl bg-card p-8 ring-1 ring-border">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <Check className="h-6 w-6 text-primary" />
            </div>
            <h2 className="mt-5 font-display text-xl font-bold">Message received</h2>
            <p className="mt-2 text-muted-foreground">
              Thanks {form.name || 'for getting in touch'} — we have your note and will reply to{' '}
              {form.email}.
            </p>
            <Button
              variant="outline"
              className="mt-6 rounded-full"
              onClick={() => {
                setForm({ name: '', email: '', message: '' });
                setState('idle');
              }}
            >
              Send another message
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-2xl bg-card p-6 ring-1 ring-border">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="contact-name">Your name</Label>
                <Input
                  id="contact-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="contact-email">Email address</Label>
                <Input
                  id="contact-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1.5"
                />
              </div>
            </div>
            <div className="mt-4">
              <Label htmlFor="contact-message">How can we help?</Label>
              <Textarea
                id="contact-message"
                required
                rows={6}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="mt-1.5"
                placeholder="Tell us what you need…"
              />
            </div>
            {error && (
              <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              disabled={state === 'loading'}
              className="mt-5 h-12 rounded-xl px-8"
            >
              {state === 'loading' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send message'}
            </Button>
          </form>
        )}

        <aside className="space-y-4">
          <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
            <h2 className="font-display text-base font-bold">Other ways to reach us</h2>
            <ul className="mt-4 space-y-3.5 text-sm">
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span className="text-muted-foreground">[add your support email address]</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span className="text-muted-foreground">[add your phone number]</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span className="text-muted-foreground">[add your mailing address]</span>
              </li>
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">
              These placeholders are intentionally blank — replace them with your real details.
            </p>
          </div>
          <div className="rounded-2xl bg-secondary/60 p-6">
            <h2 className="font-display text-base font-bold text-secondary-foreground">
              Run a business?
            </h2>
            <p className="mt-2 text-sm text-secondary-foreground/80">
              Merchant questions are answered fastest through the merchant signup flow.
            </p>
            <Button asChild className="mt-4 rounded-full">
              <Link to="/sell">Sell with Saveers</Link>
            </Button>
          </div>
        </aside>
      </div>
    </PageShell>
  );
};

export const FAQ: React.FC = () => (
  <PageShell
    title="Frequently asked questions"
    intro="How vouchers work, what happens if you do not use one, and what listing costs a business."
  >
    <Accordion type="single" collapsible className="w-full">
      {FAQS.map((item, i) => (
        <AccordionItem key={item.q} value={`item-${i}`}>
          <AccordionTrigger className="text-left font-display text-base font-bold">
            {item.q}
          </AccordionTrigger>
          <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
            {item.a}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
    <div className="mt-10 rounded-2xl bg-card p-6 text-center ring-1 ring-border">
      <h2 className="font-display text-lg font-bold">Still stuck?</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Send us the voucher code and we will sort it out.
      </p>
      <Button asChild className="mt-5 rounded-full">
        <Link to="/contact">Contact support</Link>
      </Button>
    </div>
  </PageShell>
);

export const Terms: React.FC = () => (
  <PageShell
    title="Terms of service"
    intro="The rules for buying and redeeming vouchers on Saveers. Written to be read, not to be skipped."
  >
    <Prose>
      <h2>1. What Saveers is</h2>
      <p>
        Saveers is a marketplace. We advertise and sell vouchers on behalf of independent local
        businesses ("merchants"). The merchant, not Saveers, provides the goods or services described
        on each deal page and is responsible for the quality and safety of what they provide.
      </p>
      <h2>2. Buying a voucher</h2>
      <p>
        When you buy, you receive a voucher with a unique code. The purchase price is charged at
        checkout. Quantity limits, start dates, blackout dates and appointment requirements are listed
        in the fine print of each deal and form part of these terms.
      </p>
      <h2>3. Promotional value and paid value</h2>
      <p>
        Each voucher has a paid value (what you paid) and a promotional value (the extra discount).
        The promotional value expires on the date shown on the voucher. Unless prohibited by
        applicable law, the paid value does not expire and remains redeemable with the merchant.
      </p>
      <h2>4. Redemption</h2>
      <p>
        Vouchers are redeemed in person by presenting the code. A voucher can be redeemed once. Once a
        merchant marks a code redeemed it cannot be reused, so treat it like cash.
      </p>
      <h2>5. Refunds</h2>
      <p>
        Contact us if a merchant closes, refuses a valid voucher, or the experience differs materially
        from what was advertised. Where a voucher is unredeemed, we will work with you and the
        merchant on a refund or a replacement of equal value.
      </p>
      <h2>6. Merchant obligations</h2>
      <p>
        Merchants agree to honour every valid voucher during their stated hours, to describe offers
        accurately, and to keep enough capacity to serve the quantity they publish. Saveers deducts an
        agreed commission from each sale and pays the balance to the merchant.
      </p>
      <h2>7. Acceptable use</h2>
      <p>
        Do not resell vouchers commercially, attempt to duplicate codes, or use automated tools to buy
        beyond the stated limits. Accounts doing so may be suspended and affected vouchers voided.
      </p>
      <h2>8. Changes and contact</h2>
      <p>
        We may update these terms as the service changes; material changes will be announced on this
        page. Questions about these terms go through the Contact page. The registered legal entity and
        governing jurisdiction for this agreement are not filled in yet and should be added before
        launch.
      </p>
    </Prose>
  </PageShell>
);

export const Privacy: React.FC = () => (
  <PageShell
    title="Privacy policy"
    intro="What we collect when you browse and buy, why we collect it, and how to get it removed."
  >
    <Prose>
      <h2>Information we collect</h2>
      <p>
        When you buy a voucher we collect your name, email address and, where tax rules require it,
        your state or region. When you create an account we store your email and your saved deals.
        Card details are entered directly with our payment processor and never reach Saveers servers.
      </p>
      <h2>How we use it</h2>
      <p>
        To issue and email your vouchers, to let merchants validate a code at redemption, to provide
        order history in your account, and — if you opted in — to send daily deal emails. Merchants
        see only what they need to redeem a voucher: the code, the deal and its status.
      </p>
      <h2>Marketing email</h2>
      <p>
        Daily deal alerts are opt-in and every message includes a one-click unsubscribe. Unsubscribing
        never affects vouchers you have already bought.
      </p>
      <h2>Cookies and analytics</h2>
      <p>
        We use essential cookies to keep you signed in and to remember your cart and city, plus
        aggregate analytics to understand which deals people find useful. We do not sell personal
        data.
      </p>
      <h2>Retention and your rights</h2>
      <p>
        Order and voucher records are kept while a voucher is redeemable and afterwards for the period
        tax rules require. You can request a copy of your data or ask us to delete your account
        through the Contact page.
      </p>
      <h2>Data controller</h2>
      <p>
        The legal entity responsible for this data, its registered address and a privacy contact
        address still need to be added here before launch.
      </p>
    </Prose>
  </PageShell>
);
