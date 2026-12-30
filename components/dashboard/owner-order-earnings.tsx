import Link from "next/link";
import {requireAdmin,requireStoreOwner} from '@/lib/auth';
import {createAdminClient} from '@/lib/supabase/admin';
import {orderFinancials,money,type StoreFinancialOrder} from '@/lib/store-financials';
export async function OwnerOrderEarnings({orderId,admin=false}:{orderId:string;admin?:boolean}){
 const user=admin?await requireAdmin():await requireStoreOwner();
 let query=createAdminClient().from('orders').select('id,status,subtotal_cents,platform_fee_cents,stores!inner(owner_id),owner_earnings(policy_version,processing_fee_cents,gross_owner_cents,original_owner_cents,processing_fee_shortfall_cents,owner_cents,status,transferred_cents,reversed_cents)').eq('id',orderId);
 if(!admin)query=query.eq('stores.owner_id',user.id);
 const {data,error}=await query.single();if(error||!data)throw new Error('Could not load owner earnings');
 const f=orderFinancials(data as unknown as StoreFinancialOrder);
 return <section className="rounded-lg border p-5 space-y-4"><h2 className="text-xl font-semibold">Owner earnings</h2><dl className="grid gap-4 sm:grid-cols-3">{[['Share before processing fees',f.gross],['Processing fees charged to owner',f.ownerFees],['Net owner earnings',f.feePending?null:f.earnings]].map(([label,value])=><div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-xl font-semibold">{value===null?'Pending':money(value as number)}</dd></div>)}</dl>{f.feeShortfall>0&&<p>Unpaid processing fees for review: {money(f.feeShortfall)}. No automatic bank debit has been made.</p>}<Link className="text-sm underline" href="/terms">Seller earnings and processing fee policy</Link></section>;
}
