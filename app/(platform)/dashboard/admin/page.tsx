import Link from 'next/link';
import {requireAdmin} from '@/lib/auth';
import {createAdminClient} from '@/lib/supabase/admin';
import {adminFinancialOrders} from '@/lib/admin-financial-orders';
import {summarizeAdmin,financialMetrics} from '@/lib/admin-financials';
import {money} from '@/lib/store-financials';
export default async function AdminOverviewPage(){
 await requireAdmin();const db=createAdminClient();
 const [orders,stores,claimed]=await Promise.all([adminFinancialOrders(),db.from('stores').select('id',{count:'exact',head:true}),db.from('stores').select('id',{count:'exact',head:true}).eq('claimed',true)]);
 if(stores.error||claimed.error)throw new Error('Could not load store counts');
 const totals=summarizeAdmin(orders);
 const descriptions:Record<string,string>={sales:'Paid merchandise sales, excluding refunds, shipping and tax.',production:'Sale-time product and printing costs for non-refunded sales.',profit:'Merchandise sales less recorded production costs and owner earnings. Before other expenses.',earnings:'Current owner profit shares, including pending or held amounts.',transferred:'Owner transfers less reversals. These are not bank payout confirmations.',awaiting:'Eligible owner balances still awaiting transfer.',held:'Owner balances awaiting setup or held for review.',untracked:'Older orders whose transfers are not recorded in this ledger.'};
 const cards=[{label:'Total stores',value:String(stores.count??0),description:`${claimed.count??0} claimed · ${(stores.count??0)-(claimed.count??0)} unclaimed`,href:'/dashboard/admin/stores'},
 {label:'Total orders',value:String(totals.orders),description:'All stores and all order statuses.',href:'/dashboard/admin/orders'},
 ...Object.entries(financialMetrics).filter(([key])=>key!=='untracked'||totals.untracked>0).map(([key,label])=>({label,value:money(totals[key as keyof typeof financialMetrics]),description:descriptions[key],href:`/dashboard/admin/financials?metric=${key}`}))];
 return <div className="space-y-6"><header><h1 className="text-2xl font-bold">Admin Dashboard</h1><p className="text-muted-foreground">Sales &amp; earnings across all stores · All time · USD</p></header>
 <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map(card=><Link key={card.label} href={card.href} className="block rounded-lg border p-5 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"><h2 className="text-sm text-muted-foreground">{card.label}</h2><p className="my-2 text-3xl font-semibold tabular-nums">{card.value}</p><p className="text-xs text-muted-foreground">{card.description}</p><span className="mt-4 inline-block text-sm underline">View details →</span></Link>)}</div>
 {totals.uncosted>0&&<p className="rounded-lg border p-4 text-sm">Production costs and VeryMerch profit are incomplete: {totals.uncosted} paid orders have no recorded production cost. Their sales and owner earnings are included; their costs and profit are not estimated.</p>}
 <p className="text-sm text-muted-foreground">VeryMerch profit share is merchandise margin, not final business net profit. It excludes payment processing fees, operating expenses, shipping differences, later production charges and refund-related production losses. Recorded production costs use the sale-time ledger; refunded orders are excluded from sales, cost and profit figures.</p>
 </div>;
}
