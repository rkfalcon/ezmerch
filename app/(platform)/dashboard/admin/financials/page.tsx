import Link from 'next/link';
import {adminFinancialOrders} from '@/lib/admin-financial-orders';
import {adminOrderFinancials,financialMetric,financialMetrics} from '@/lib/admin-financials';
import {earningLabels,money} from '@/lib/store-financials';
export default async function AdminFinancialDetails({searchParams}:{searchParams:Promise<{metric?:string;page?:string}>}){
 const query=await searchParams;const metric=financialMetric(query.metric);
 const orders=await adminFinancialOrders();
 const rows=orders.map(order=>({order,financials:adminOrderFinancials(order)})).filter(r=>r.financials[metric]!==null&&r.financials[metric]!==0);
 const pages=Math.max(1,Math.ceil(rows.length/50));const requested=Number(query.page);const page=Number.isFinite(requested)?Math.min(pages,Math.max(1,Math.floor(requested))):1;
 const total=rows.reduce((sum,r)=>sum+(r.financials[metric]??0),0);
 return <div className="space-y-5"><Link className="underline text-sm" href="/dashboard/admin">← Admin Dashboard</Link><header><h1 className="text-2xl font-bold">{financialMetrics[metric]}</h1><p className="text-3xl font-semibold my-2">{money(total)}</p><p className="text-sm text-muted-foreground">All stores · All time · USD · {rows.length} contributing orders</p></header>
 <nav className="flex flex-wrap gap-3" aria-label="Financial reports">{Object.entries(financialMetrics).map(([key,label])=><Link className="text-sm underline" aria-current={key===metric?'page':undefined} key={key} href={`/dashboard/admin/financials?metric=${key}`}>{label}</Link>)}</nav>
 <p className="text-sm text-muted-foreground">Costs use sale-time records; profit is before other business expenses. Refunded and unpaid orders do not contribute to sales or merchandise profit. Transfers are net of reversals.</p>
 {!rows.length?<p>No contributing orders.</p>:<div className="overflow-x-auto rounded-lg border"><table className="w-full text-left text-sm"><thead><tr>{['Store / order','Date','Sales','Production cost','VeryMerch profit share','Owner earnings','Transferred','Earnings status'].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead><tbody>{rows.slice((page-1)*50,page*50).map(({order:o,financials:f})=><tr key={o.id} className="border-t"><td className="p-3"><Link className="underline" href={`/dashboard/admin/stores/${o.store_id}`}>{o.stores?.name??'Store'}</Link><Link className="block text-xs underline" href={`/dashboard/admin/orders/${o.id}`}>{o.id}</Link></td><td className="p-3">{new Date(o.created_at).toLocaleDateString('en-US',{timeZone:'America/New_York'})}</td>{[f.sales,f.production,f.profit,f.earnings,f.transferred].map((value,index)=><td key={index} className="p-3 whitespace-nowrap tabular-nums">{value===null?'Not recorded':money(value)}</td>)}<td className="p-3">{earningLabels[f.state]??f.state}</td></tr>)}</tbody></table></div>}
 <nav className="flex gap-4" aria-label="Financial report pages">{page>1&&<Link className="underline" href={`?metric=${metric}&page=${page-1}`}>Previous</Link>}<span>Page {page} of {pages}</span>{page<pages&&<Link className="underline" href={`?metric=${metric}&page=${page+1}`}>Next</Link>}</nav></div>;
}
