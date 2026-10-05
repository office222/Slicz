import {
  UtensilsCrossed,
  Sparkles,
  Dumbbell,
  Ticket,
  Home,
  Palmtree,
  type LucideIcon,
} from 'lucide-react';

export const SITE = {
  name: 'Saveers',
  domain: 'saveers.com',
  tagline: 'Half off your city, every day.',
  defaultCommission: 0.3,
};

export type CategoryDef = {
  name: string;
  slug: string;
  icon: LucideIcon;
  blurb: string;
  tint: string;
};

export const CATEGORIES: CategoryDef[] = [
  {
    name: 'Restaurants',
    slug: 'restaurants',
    icon: UtensilsCrossed,
    blurb: 'Tasting menus, brunch and neighbourhood favourites',
    tint: 'from-orange-100 to-amber-50',
  },
  {
    name: 'Beauty & Spa',
    slug: 'beauty-spa',
    icon: Sparkles,
    blurb: 'Massage, facials, colour and blowouts',
    tint: 'from-rose-100 to-pink-50',
  },
  {
    name: 'Health & Fitness',
    slug: 'health-fitness',
    icon: Dumbbell,
    blurb: 'Studios, strength clubs and class passes',
    tint: 'from-emerald-100 to-teal-50',
  },
  {
    name: 'Things To Do',
    slug: 'things-to-do',
    icon: Ticket,
    blurb: 'Tours, escape rooms and time on the water',
    tint: 'from-sky-100 to-cyan-50',
  },
  {
    name: 'Home Services',
    slug: 'home-services',
    icon: Home,
    blurb: 'Cleaning, repairs and seasonal help',
    tint: 'from-violet-100 to-indigo-50',
  },
  {
    name: 'Getaways',
    slug: 'getaways',
    icon: Palmtree,
    blurb: 'Coastal inns, cabins and quick escapes',
    tint: 'from-teal-100 to-emerald-50',
  },
];

export const categoryBySlug = (slug?: string | null) =>
  CATEGORIES.find((c) => c.slug === slug) ?? null;

export const categoryName = (slug?: string | null) => categoryBySlug(slug)?.name ?? null;

export const CITIES = [
  'Austin',
  'Dallas',
  'Houston',
  'San Antonio',
  'Nashville',
  'Denver',
  'Phoenix',
  'Chicago',
];

export const SORTS = [
  { value: 'popular', label: 'Most popular' },
  { value: 'ending', label: 'Ending soon' },
  { value: 'price-low', label: 'Price: low to high' },
  { value: 'price-high', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest' },
  { value: 'rating', label: 'Top rated' },
];

export const HOW_IT_WORKS: Array<{ title: string; subtitle?: string; body: string }> = [
  {
    title: 'Buy Your Coupon',
    subtitle: '$1, $2, $5 or $10 Coupon Deals',
    body: 'Pick an offer, choose how many you want, and pay the coupon price plus a small processing fee. Most deals save you 40–60% off the regular price.',
  },
  {
    title: 'Get your voucher',
    body: 'Your voucher lands instantly with a unique code and QR code. Keep it on your phone or print it — both scan.',
  },
  {
    title: 'Redeem at the Business',
    body: 'Show your voucher when you visit the business and pay the merchant’s discounted deal price. The merchant scans your code, marks it redeemed, and you enjoy the savings.',
  },
];

export const MERCHANT_BENEFITS = [
  {
    title: 'Fill your quiet hours',
    body: 'Reach buyers who are actively shopping for something to do this week, not scrolling past an ad.',
  },
  {
    title: 'No upfront cost',
    body: 'Listing is free. Saveers only earns when a voucher sells, so a deal that does not sell costs you nothing.',
  },
  {
    title: 'You set the terms',
    body: 'Cap the quantity, choose the run dates, set blackout days and write your own fine print.',
  },
  {
    title: 'Redemption that takes a second',
    body: 'Staff type or scan the code on any phone or tablet. Valid, already used and expired are impossible to confuse.',
  },
  {
    title: 'Real numbers, not vanity metrics',
    body: 'Views, units sold, redemption rate and payout per deal — all in one dashboard.',
  },
  {
    title: 'New customers who come back',
    body: 'Track new versus repeat buyers so you know which offers actually built a regular.',
  },
];

export const FAQS = [
  {
    q: 'How do Saveers vouchers work?',
    a: 'You buy a voucher at a discount, we email it to you and store it in your account. Show the code at the business during their normal hours and they redeem it on the spot. The value you paid never expires under most state laws, even if the promotional discount does.',
  },
  {
    q: 'When can I use my voucher?',
    a: 'As soon as it arrives, unless the deal page lists a start date or blackout dates. Anything that needs an appointment says so in the fine print, so book early for weekend slots.',
  },
  {
    q: 'What if I never use it?',
    a: 'The promotional value expires on the date printed on the voucher, but the amount you paid stays redeemable toward the same business as long as they are trading. Contact us if a business closes and we will make it right.',
  },
  {
    q: 'Can I buy a deal as a gift?',
    a: 'Yes. Every voucher has a unique code that is not tied to your name at the counter, so you can print it or forward it. Most deals allow extra purchases specifically as gifts — check the limit in the fine print.',
  },
  {
    q: 'How many can I buy?',
    a: 'Each deal sets its own limit, usually one or two per customer plus a couple more as gifts. The limit is always shown in the fine print on the deal page.',
  },
  {
    q: 'What does it cost a business to list?',
    a: 'Nothing upfront. Saveers takes a commission on each voucher sold — 30% by default — and the rest is paid out to the business. The deal builder shows the exact payout per voucher before anything is published.',
  },
  {
    q: 'How quickly do businesses get paid?',
    a: 'Payouts run on a rolling schedule after a deal goes live, and the merchant dashboard shows gross sales, commission and net payout per deal at all times.',
  },
  {
    q: 'Do you sell in my city?',
    a: 'Saveers is built city by city. Pick your city from the selector at the top of the homepage — if we are not live near you yet, sign up for daily deal alerts and you will hear the moment we are.',
  },
];
