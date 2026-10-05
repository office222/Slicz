import React, { useState } from 'react';
import { BarChart3, Box, Camera, CreditCard, Image, Package, Plus, Settings, ShoppingBag, Sparkles, Star, Store, Tag, Truck, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
const items=[['Overview',BarChart3],['Products',Package],['Collections',Box],['Orders',ShoppingBag],['Coupons',Tag],['Store Design',Store],['Customers',Users],['Reviews',Star],['Shipping',Truck],['POD & Fulfillment',Package],['Photo Studio',Camera],['Billing',CreditCard],['Settings',Settings]] as const;
export default function SellerDashboardDemo(){const [tab,setTab]=useState('Overview');return <div className="min-h-screen min-w-0 overflow-hidden bg-muted/30"><div className="mx-auto grid min-w-0 max-w-7xl lg:grid-cols-[15rem_1fr]"><aside className="min-w-0 max-w-full overflow-hidden border-b border-border bg-card p-4 lg:min-h-screen lg:border-b-0 lg:border-r"><p className="px-3 py-2 text-xl font-black text-primary">SLICZ SELLER</p><nav className="mt-3 flex min-w-0 max-w-full gap-1 overflow-x-auto lg:flex-col">{items.map(([label,Icon])=><Button key={label} variant={tab===label?'secondary':'ghost'} className="shrink-0 justify-start" onClick={()=>setTab(label)}><Icon className="h-4 w-4"/>{label}</Button>)}</nav></aside><main className="min-w-0 max-w-full overflow-hidden p-4 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><p className="text-xs font-bold uppercase text-primary">Demonstration dashboard</p><h1 className="mt-1 text-3xl font-black">{tab}</h1><p className="mt-1 text-muted-foreground">Fudged Up Designs · Seller tools preview</p></div><div className="flex min-w-0 flex-wrap gap-2"><Button><Plus/>Add Product</Button><Button variant="outline"><Tag/>Create Coupon</Button></div></div>{tab==='Photo Studio'?<PhotoStudio/>:tab==='POD & Fulfillment'?<Fulfillment/>:<Overview/>}</main></div></div>}
function Overview(){
  const metrics = [['Sales','$4,820'],['Orders','126'],['Visitors','3,842'],['Conversion','3.3%'],['Store rating','4.9']];
  return <>
    <div className="mt-8 grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {metrics.map(([label,value]) => <div key={label} className="min-w-0 rounded-lg border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-black">{value}</p>
      </div>)}
    </div>
    <div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-2">
      <div className="min-w-0 rounded-lg border border-border bg-card p-6">
        <h2 className="font-bold">Quick actions</h2>
        <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
          {['Customize Store','Connect Fulfillment','Improve Product Photo','View Coupon Claims'].map(label => <Button key={label} variant="outline" className="min-w-0 whitespace-normal">{label}</Button>)}
        </div>
      </div>
      <div className="min-w-0 rounded-lg border border-border bg-card p-6">
        <h2 className="font-bold">Marketplace performance</h2>
        <p className="mt-3 break-words text-sm text-muted-foreground">Ratings, sales and buyer engagement can help trusted products rise naturally. These figures are sample content.</p>
        <div className="mt-5 h-3 overflow-hidden rounded-full bg-muted"><div className="h-full w-3/4 bg-primary"/></div>
      </div>
    </div>
  </>;
}
function PhotoStudio(){return <div className="mt-8 rounded-lg border border-border bg-card p-6"><div className="flex items-center gap-3"><div className="rounded-lg bg-primary/15 p-3 text-primary"><Sparkles/></div><div><h2 className="text-xl font-black">AI Photo Studio</h2><p className="text-sm text-muted-foreground">Visual demonstration only · no provider or payment connected</p></div></div><p className="mt-5 max-w-2xl">Upload an ordinary product photo and create a cleaner, professional marketplace image for $1.</p><div className="mt-6 grid gap-4 md:grid-cols-5">{['Upload image','Select style','Generate preview','Approve & pay','Clean final image'].map((s,i)=><div key={s} className="rounded-lg border border-border bg-muted/50 p-4"><span className="text-xs font-black text-primary">0{i+1}</span><p className="mt-2 text-sm font-bold">{s}</p></div>)}</div><div className="relative mt-6 flex aspect-video max-w-xl items-center justify-center overflow-hidden rounded-lg bg-muted"><Image className="h-16 w-16 text-muted-foreground"/><span className="absolute rotate-[-18deg] text-4xl font-black text-foreground/20 sm:text-6xl">SLICZ PREVIEW</span></div></div>}
function Fulfillment(){return <div className="mt-8 grid gap-4 md:grid-cols-2">{['Printful','Printify','Self-Fulfilled','Handmade','Other Provider'].map((x,i)=><div key={x} className="rounded-lg border border-border bg-card p-5"><div className="flex items-center justify-between"><h2 className="font-black">{x}</h2><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-bold">{i<2?'Coming Soon':'Demo'}</span></div><p className="mt-3 text-sm text-muted-foreground">Shipping rules · production times · returns · tracking · provider instructions</p><Button variant="outline" className="mt-4" disabled={i<2}>Configure demo</Button></div>)}</div>}
