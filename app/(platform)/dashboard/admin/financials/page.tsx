import {AdminOrderFinancialTable} from '@/components/dashboard/admin-order-financial-table';
import Link from 'next/link';
import {adminFinancialOrders} from '@/lib/admin-financial-orders';
import {adminOrderFinancials,financialMetric,financialMetrics} from '@/lib/admin-financials';
import {money} from '@/lib/store-financials';
export default async function AdminFinancialDetails({searchParams}:{searchParams:Promise<{metric?:string;page?:string;pending?:string}>}){
 const query=await searchParams;const metric=financialMetric(query.metric);
 const orders=await adminFinancialOrders();
 const rows=orders.map(order=>({order,financials:adminOrderFinancials(order)})).filter(r=>query.pending==='1'?r.financials.net===null:r.financials[metric]!==null&&r.financials[metric]!==0);
 const pages=Math.max(1,Math.ceil(rows.length/50));const requested=Number(query.page);const page=Number.isFinite(requested)?Math.min(pages,Math.max(1,Math.floor(requested))):1;
 const total=rows.reduce((sum,r)=>sum+(r.financials[metric]??0),0);
 return <div className="space-y-5"><Link className="underline text-sm" href="/dashboard/admin">← Admin Dashboard</Link><header><h1 className="text-2xl font-bold">{financialMetrics[metric]}</h1><p className="text-3xl font-semibold my-2">{query.pending==='1'?'Pending reconciliation':money(total)}</p><p className="text-sm text-muted-foreground">All stores · All time · USD · {rows.length} orders</p></header>
 <nav className="flex flex-wrap gap-3" aria-label="Financial reports">{Object.entries(financialMetrics).map(([key,label])=><Link className="text-sm underline" aria-current={key===metric?'page':undefined} key={key} href={`/dashboard/admin/financials?metric=${key}`}>{label}</Link>)}</nav>
 <p className="text-sm text-muted-foreground">Actual provider amounts are refreshed regularly. Net profit includes shipping, Stripe fees and owner earnings, before general business overhead. Missing fees or costs are not assumed to be zero.</p>
 {!rows.length?<p>No orders.</p>:<AdminOrderFinancialTable orders={rows.slice((page-1)*50,page*50).map(r=>r.order)}/>}
 <nav className="flex gap-4" aria-label="Financial report pages">{page>1&&<Link className="underline" href={`?metric=${metric}&pending=${query.pending??'0'}&page=${page-1}`}>Previous</Link>}<span>Page {page} of {pages}</span>{page<pages&&<Link className="underline" href={`?metric=${metric}&pending=${query.pending??'0'}&page=${page+1}`}>Next</Link>}</nav></div>;
}
