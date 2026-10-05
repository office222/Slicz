import React from 'react';
import { Heart, Star, Ticket, WandSparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { money } from '@/lib/format';
import { storeForProduct, type SliczProduct } from '@/data/slicz';

type Props = { product: SliczProduct; compact?: boolean };
export default function SliczProductCard({ product, compact = false }: Props) {
  const store = storeForProduct(product);
  return <article className="group flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
    <Link to={`/products/${product.slug}`} className="relative block aspect-square overflow-hidden bg-muted">
      <img src={product.image} alt={product.name} width={1200} height={1200} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
      {product.badge && <span className="absolute left-3 top-3 rounded-full bg-primary px-2.5 py-1 text-[11px] font-extrabold uppercase text-primary-foreground">{product.badge}</span>}
      <Button type="button" size="icon" variant="secondary" aria-label={`Favorite ${product.name}`} className="absolute right-3 top-3 h-9 w-9 rounded-full"><Heart className="h-4 w-4" /></Button>
    </Link>
    <div className="flex flex-1 flex-col p-4">
      <Link to={`/stores/${store.slug}`} className="text-xs font-bold uppercase text-primary hover:underline">{store.name}</Link>
      <h3 className="mt-1.5 line-clamp-2 font-display text-base font-extrabold"><Link to={`/products/${product.slug}`} className="hover:text-primary">{product.name}</Link></h3>
      <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><Star className="h-3.5 w-3.5 fill-current text-retro-yellow" /><b className="text-foreground">{product.rating}</b><span>({product.reviewCount})</span></div>
      <div className="mt-3 flex flex-wrap items-baseline gap-2"><strong className="text-lg">{money(product.price)}</strong>{product.originalPrice && <span className="text-sm text-muted-foreground line-through">{money(product.originalPrice)}</span>}</div>
      {product.coupon && <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-retro-coral"><Ticket className="h-3.5 w-3.5" />{product.coupon.label}</p>}
      {product.personalize && <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><WandSparkles className="h-3.5 w-3.5" />Personalize It</p>}
      {!compact && <Button asChild variant="outline" className="mt-4 w-full"><Link to={`/products/${product.slug}`}>View product</Link></Button>}
    </div>
  </article>;
}
