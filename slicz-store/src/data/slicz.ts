import teeImage from '@/assets/slicz-tee.jpg';
import mugImage from '@/assets/slicz-mug.jpg';
import selfCareImage from '@/assets/slicz-selfcare.jpg';
import heroImage from '@/assets/slicz-hero.jpg';
import type { Deal } from '@/lib/dealsApi';

export { heroImage };

export type SliczCoupon = { label: string; detail: string };
export type SliczStore = {
  slug: string; name: string; monogram: string; description: string; rating: number;
  reviewCount: number; banner: string; policies: string[]; fulfillment: string;
};
export type SliczProduct = {
  id: string; slug: string; name: string; storeSlug: string; category: string; price: number;
  originalPrice?: number; image: string; images: string[]; rating: number; reviewCount: number;
  badge?: string; personalize?: boolean; coupon?: SliczCoupon; colors: string[]; sizes: string[];
  description: string; shipping: string; returnInfo: string;
};

export const SLICZ = {
  name: 'SLICZ', tagline: 'Very Slick Designs.', promise: 'Let SLICZ make you slick.',
};

export const STORES: SliczStore[] = [
  {
    slug: 'fudged-up-designs', name: 'Fudged Up Designs', monogram: 'FU', rating: 4.9, reviewCount: 842,
    banner: teeImage, fulfillment: 'Print partner · Demo',
    description: 'Loud originals, dry humor and unapologetically wearable art for people who refuse to blend in.',
    policies: ['Made to order in 2–4 business days', 'Size exchanges accepted within 14 days', 'Personalized items are final sale'],
  },
  {
    slug: 'giffted', name: 'GIFFTED', monogram: 'G', rating: 4.8, reviewCount: 516,
    banner: selfCareImage, fulfillment: 'Handmade & self-fulfilled · Demo',
    description: 'Colorful gifts, small-batch self-care and personal touches made for very good days.',
    policies: ['Ships in 1–3 business days', 'Returns accepted on unused standard items', 'Gift notes included free'],
  },
];

const base = {
  colors: ['Black', 'Aqua', 'Coral'], sizes: ['S', 'M', 'L', 'XL'],
  shipping: 'Estimated arrival in 5–8 business days', returnInfo: 'Returns accepted within 14 days on non-personalized items.',
};

export const PRODUCTS: SliczProduct[] = [
  { ...base, id:'p1', slug:'cosmic-slick-oversized-tee', name:'Cosmic Slick Oversized Tee', storeSlug:'fudged-up-designs', category:'T-Shirts', price:3200, originalPrice:4000, image:teeImage, images:[teeImage,heroImage], rating:4.9, reviewCount:184, badge:'Slick Pick', coupon:{label:'Pay $1 today & save $10',detail:'Active product coupon · Demo'}, personalize:false, description:'Heavyweight cotton, relaxed shoulders and an original cosmic print designed to make an entrance.' },
  { ...base, id:'p2', slug:'very-slick-personalized-tee', name:'Very Slick Personalized Tee', storeSlug:'fudged-up-designs', category:'Personalized Products', price:3600, image:teeImage, images:[teeImage,heroImage], rating:4.8, reviewCount:96, badge:'Trending', personalize:true, description:'Add an approved name or short message beneath the original artwork. The core design stays creator-owned.' },
  { ...base, id:'p3', slug:'retro-rebel-weekend-shirt', name:'Retro Rebel Weekend Shirt', storeSlug:'fudged-up-designs', category:'Retro Clothing', price:4400, originalPrice:5200, image:teeImage, images:[teeImage,heroImage], rating:4.7, reviewCount:73, coupon:{label:'$10 off orders over $50',detail:'Store minimum coupon · Demo'}, description:'A washed retro shirt with a slightly rebellious finish and easy unisex fit.' },
  { ...base, id:'p4', slug:'fudged-up-birthday-tee', name:'Fudged Up Birthday Tee', storeSlug:'fudged-up-designs', category:'Funny & Fudged Up', price:2900, image:teeImage, images:[teeImage,heroImage], rating:4.9, reviewCount:212, badge:'Best Seller', personalize:true, description:'Birthday energy without the polite filter. Add an approved year or name.' },
  { ...base, id:'p5', slug:'still-slick-after-60-tee', name:'Still Slick After 60 Tee', storeSlug:'fudged-up-designs', category:'Growing Older', price:3100, image:teeImage, images:[teeImage,heroImage], rating:4.8, reviewCount:128, description:'A celebratory graphic tee for getting older without getting boring.' },
  { ...base, id:'p6', slug:'color-pop-maker-mug', name:'Color Pop Maker Mug', storeSlug:'giffted', category:'Mugs & Drinkware', price:2400, originalPrice:3000, image:mugImage, images:[mugImage,selfCareImage], rating:4.9, reviewCount:143, badge:'New & Slick', personalize:true, coupon:{label:'Pay $2 today & save $15',detail:'Active product coupon · Demo'}, sizes:['12 oz','16 oz'], description:'A hand-finished ceramic mug with an approved name option and joyful color-block artwork.' },
  { ...base, id:'p7', slug:'good-day-gift-box', name:'Good Day Candle & Soap Box', storeSlug:'giffted', category:'Candles & Soap', price:4800, originalPrice:5800, image:selfCareImage, images:[selfCareImage,mugImage], rating:4.9, reviewCount:88, badge:'Slick Pick', coupon:{label:'Free shipping coupon',detail:'Shipping coupon · Demo'}, sizes:['Gift box'], description:'A small-batch candle and three artisan soaps packed for instant gifting.' },
  { ...base, id:'p8', slug:'reset-ritual-self-care-set', name:'Reset Ritual Self-Care Set', storeSlug:'giffted', category:'Beauty & Self-Care', price:4200, image:selfCareImage, images:[selfCareImage,mugImage], rating:4.7, reviewCount:65, colors:['Citrus','Lavender','Fresh'], sizes:['Standard'], description:'A colorful handmade reset ritual with soap, candle and a simple care card.' },
  { ...base, id:'p9', slug:'you-made-it-art-print', name:'You Made It Art Print', storeSlug:'giffted', category:'Art & Gifts', price:1800, image:mugImage, images:[mugImage,heroImage], rating:4.8, reviewCount:54, personalize:true, colors:['Aqua','Coral','Lime'], sizes:['8×10','11×14'], description:'A bright graphic print personalized only with an approved name and date.' },
  { ...base, id:'p10', slug:'build-your-own-color-mug', name:'Create Your Own Color Mug', storeSlug:'giffted', category:'Create Your Own', price:2800, image:mugImage, images:[mugImage,selfCareImage], rating:4.8, reviewCount:102, badge:'Personalize It', personalize:true, coupon:{label:'Collection-wide coupon',detail:'Create Your Own collection · Demo'}, sizes:['12 oz','16 oz'], description:'Choose an approved palette, font and short message while the seller’s original layout remains locked.' },
];

export const CATEGORIES = [
  ['T-Shirts','t-shirts',teeImage],['Retro Clothing','retro-clothing',heroImage],['Personalized Products','personalized-products',mugImage],
  ['Mugs & Drinkware','mugs-drinkware',mugImage],['Beauty & Self-Care','beauty-self-care',selfCareImage],['Candles & Soap','candles-soap',selfCareImage],
  ['Art & Gifts','art-gifts',mugImage],['Growing Older','growing-older',teeImage],['Funny & Fudged Up','funny-fudged-up',teeImage],['Create Your Own','create-your-own',heroImage],
] as const;

export const getProduct = (slug?: string) => PRODUCTS.find((p) => p.slug === slug);
export const getStore = (slug?: string) => STORES.find((s) => s.slug === slug);
export const productsForStore = (slug: string) => PRODUCTS.filter((p) => p.storeSlug === slug);
export const storeForProduct = (product: SliczProduct) => getStore(product.storeSlug) ?? STORES[0];
export const productAsDeal = (product: SliczProduct): Deal => {
  const store = storeForProduct(product);
  return {
    id: product.id, merchant_id: store.slug, title: product.name, slug: `product:${product.slug}`,
    category: product.category, tagline: product.description, description: product.description,
    whats_included: ['One physical product', 'Selected options', ...(product.personalize ? ['Seller-approved personalization'] : [])],
    fine_print: ['Phase 1 demonstration item — no live payment or fulfillment'],
    original_price: product.originalPrice ?? product.price, deal_price: product.price,
    quantity_total: 100, quantity_sold: product.reviewCount, starts_at: null, ends_at: null,
    expires_at: null, status: 'demo', images: product.images, neighborhood: null, distance_km: null,
    rating: product.rating, review_count: product.reviewCount, views: 0, featured: product.badge === 'Slick Pick',
    created_at: new Date(0).toISOString(),
    merchants: { id: store.slug, owner_id: null, name: store.name, slug: store.slug, category: 'Creator store', email: null, phone: null, address: null, city: null, neighborhood: null, description: store.description, logo_url: null, hours: null, status: 'demo', rating: store.rating, review_count: store.reviewCount, created_at: new Date(0).toISOString() },
  };
};
