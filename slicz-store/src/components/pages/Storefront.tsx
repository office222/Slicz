import React, { useState } from 'react';
import { Heart, ShieldCheck, Star } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import SliczProductCard from '@/components/site/SliczProductCard';
import { getStore, productsForStore } from '@/data/slicz';
export default function Storefront() {
  const { slug } = useParams(); const store = getStore(slug); const [followed,setFollowed]=useState(false);
  if (!store) return <div className="mx-auto max-w-3xl px-4 py-24 text-center"><h1 className="text-3xl font-bold">Store not found</h1><Button asChild className="mt-6"><Link to="/deals">Shop SLICZ</Link></Button></div>;
  const products=productsForStore(store.slug);
  return <div className="pb-16">
    <section className="relative min-h-72 overflow-hidden bg-muted"><img src={store.banner} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40"/><div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent"/><div className="relative mx-auto flex min-h-72 max-w-7xl items-end px-4 pb-8 sm:px-6 lg:px-8"><div className="flex w-full flex-col gap-5 sm:flex-row sm:items-end"><div className="flex h-20 w-20 items-center justify-center rounded-lg bg-primary text-2xl font-black text-primary-foreground ring-4 ring-background">{store.monogram}</div><div className="flex-1"><p className="text-sm font-bold uppercase text-primary">SLICZ demonstration store</p><h1 className="mt-1 text-3xl font-black sm:text-5xl">{store.name}</h1><p className="mt-2 flex items-center gap-2 text-sm"><Star className="h-4 w-4 fill-current text-retro-yellow"/> {store.rating} · {store.reviewCount} reviews · {store.fulfillment}</p></div><Button onClick={()=>setFollowed(!followed)} variant={followed?'secondary':'default'}><Heart className={followed?'fill-current':''}/>{followed?'Following':'Favorite store'}</Button></div></div></section>
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"><div className="grid gap-8 lg:grid-cols-[1fr_18rem]"><div><h2 className="text-2xl font-black">Originals from {store.name}</h2><p className="mt-3 max-w-3xl text-muted-foreground">{store.description}</p><div className="mt-7 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{products.map(p=><SliczProductCard key={p.id} product={p}/>)}</div></div><aside className="h-fit rounded-lg border border-border bg-card p-5"><ShieldCheck className="h-6 w-6 text-primary"/><h2 className="mt-3 font-bold">Store policies</h2><ul className="mt-3 space-y-3 text-sm text-muted-foreground">{store.policies.map(p=><li key={p}>• {p}</li>)}</ul><div className="mt-5 rounded-md bg-muted p-3 text-xs"><b className="text-foreground">Demo notice</b><br/>Ordering and fulfillment are not live in Phase 1.</div></aside></div></div>
  </div>;
}
