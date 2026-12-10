'use client';
import {useState} from 'react';
import Link from 'next/link';
import {customerStatusLabels} from '@/lib/customer-order-status';
import {earningLabels,money,orderFinancials,type StoreFinancialOrder} from '@/lib/store-financials';
import {RefreshStatusButton} from '@/components/dashboard/refresh-status-button';
export function StoreOrderList({orders,basePath}:{orders:StoreFinancialOrder[];basePath:string}){
 const [page,setPage]=useState(1);const pages=Math.max(1,Math.ceil(orders.length/25));const current=Math.min(page,pages);
 return <div className="space-y-5"><header className="flex flex-wrap justify-between gap-4"><div><h1 className="text-2xl font-bold">Orders</h1><p>Sales, owner earnings and shipping updates for every order.</p></div><RefreshStatusButton/></header>
 <div className="space-y-3">{!orders.length?<p>No orders yet.</p>:orders.slice((current-1)*25,current*25).map(o=>{const t=o.order_tracking as {status:string}|null;const f=orderFinancials(o);return <article key={o.id} className="rounded-lg border p-4 space-y-4">
  <div><strong>{customerStatusLabels[t?.status??'received']}</strong><p>{o.customer_email}</p><p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{new Date(o.created_at).toLocaleDateString()} · {o.id}</p></div>
  <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[['Order total',o.total_cents],['Merchandise sales',f.sales],['Net owner earnings',f.earnings],['Transferred to Stripe',f.transferred]].map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-lg font-semibold tabular-nums">{label==='Net owner earnings'&&f.feePending?'Pending':label==='Transferred to Stripe'&&f.state==='legacy'?'Not recorded':money(value as number)}</dd></div>)}</dl>
  <p className="text-sm">Owner share before fees: {money(f.gross)} · Processing fees charged to owner: {f.ownerFees===null?'Pending':money(f.ownerFees)}{f.feeShortfall>0&&<> · Unpaid fees for review: {money(f.feeShortfall)}</>}</p>
  <p className="text-sm">Earnings status: {earningLabels[f.state]??'Processing'}</p>
  <Link className="underline text-sm" href={`${basePath}/${o.id}`}>View order details</Link>
 </article>})}</div>
 <p className="text-xs text-muted-foreground">Sales exclude shipping, tax and refunded orders. Net owner earnings deduct processing fees under the order’s policy. Existing orders retain their original fee policy. Transfers are to Stripe, not confirmation of a bank deposit.</p>
 {pages>1&&<nav aria-label="Order pages" className="flex items-center gap-4"><button className="rounded border px-3 py-2 disabled:opacity-40" disabled={current===1} onClick={()=>setPage(current-1)}>Previous</button><span>Page {current} of {pages}</span><button className="rounded border px-3 py-2 disabled:opacity-40" disabled={current===pages} onClick={()=>setPage(current+1)}>Next</button></nav>}
 </div>;
}
