import Link from "next/link";
import {orderFinancials,money,summarizeStore,type StoreFinancialOrder} from '@/lib/store-financials';
export function StoreFinancialSummary({orders}:{orders:StoreFinancialOrder[]}){
 const s=summarizeStore(orders);
 return <section className="space-y-4 mb-6" aria-label="Store sales and earnings">
  <div><h2 className="text-xl font-semibold">Sales &amp; earnings</h2><p className="text-sm text-muted-foreground">All-time totals · USD · {s.orders} orders</p></div>
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[
   ['Merchandise sales',s.sales,'Paid merchandise sales, excluding refunded orders, shipping and tax.'],
   ['Owner earnings (profit share)',s.earnings,'Your recorded share after product costs, the VeryMerch share and applicable processing fees. Includes pending or held earnings.'],
   ['Transferred to Stripe',s.transferred,'Transfers less reversals. Bank deposits follow your Stripe payout schedule.'],
   ['Awaiting transfer',s.awaiting,'Eligible earnings that have not yet transferred.'],
   ['Pending setup / on hold',s.held,'Earnings awaiting payout setup or held for review.'],
  ].map(([label,value,description])=><div key={label} className="rounded-lg border p-5"><h3 className="text-sm text-muted-foreground">{label}</h3><p className="my-2 text-3xl font-semibold tabular-nums">{money(value as number)}</p><p className="text-xs text-muted-foreground">{description}</p></div>)}</div>
  {s.untracked>0&&<p className="text-sm">{money(s.untracked)} of earnings are from older orders without transfer tracking in this ledger.</p>}
  <p className="text-sm">Processing fees charged to owners: {money(orders.reduce((sum,o)=>sum+(orderFinancials(o).ownerFees??0),0))}. {orders.filter(o=>orderFinancials(o).feePending).length} orders awaiting fee calculation. <Link className="underline" href="/terms">Seller earnings policy</Link></p>
  <p className="text-xs text-muted-foreground">Owner earnings are your merchandise profit share, before your own business expenses and taxes. They are not the full customer payment.</p>
 </section>;
}
