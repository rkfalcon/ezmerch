import Link from 'next/link';
import {adminFinancialOrders} from '@/lib/admin-financial-orders';
import {AdminOrderFinancialTable} from '@/components/dashboard/admin-order-financial-table';
export default async function AdminOrdersPage({searchParams}:{searchParams:Promise<{page?:string}>}){
 const query=await searchParams;const orders=await adminFinancialOrders();const pages=Math.max(1,Math.ceil(orders.length/50));const requested=Number(query.page);const page=Number.isFinite(requested)?Math.min(pages,Math.max(1,Math.floor(requested))):1;
 return <div className="space-y-5"><header><h1 className="text-2xl font-bold">All Orders</h1><p>Payments, actual provider costs, owner earnings and VeryMerch net profit across all stores.</p></header>
 {orders.length?<AdminOrderFinancialTable orders={orders.slice((page-1)*50,page*50)}/>:<p>No orders yet.</p>}
 <p className="text-sm text-muted-foreground">Net profit uses Stripe payment and fee records, Printful’s full reported total, customer tax liability and owner earnings. Missing data is marked Pending. Costs may change during fulfillment.</p>
 <nav className="flex gap-4" aria-label="Orders pages">{page>1&&<Link className="underline" href={`?page=${page-1}`}>Previous</Link>}<span>Page {page} of {pages} · {orders.length} orders</span>{page<pages&&<Link className="underline" href={`?page=${page+1}`}>Next</Link>}</nav></div>;
}
