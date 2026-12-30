import {requireAdmin} from '@/lib/auth';
import {createAdminClient} from '@/lib/supabase/admin';
import {adminOrderFinancials,type AdminFinancialOrder} from '@/lib/admin-financials';
import {money} from '@/lib/store-financials';
export async function AdminOrderActualProfit({orderId}:{orderId:string}){
 await requireAdmin();
 const {data,error}=await createAdminClient().from('orders').select('id,status,subtotal_cents,platform_fee_cents,order_actual_financials(*),owner_earnings(policy_version,processing_fee_cents,gross_owner_cents,original_owner_cents,processing_fee_shortfall_cents,owner_cents,status,transferred_cents,reversed_cents)').eq('id',orderId).single();
 if(error||!data)throw new Error('Could not load order financials');
 const order=data as unknown as AdminFinancialOrder;const f=adminOrderFinancials(order);const a=order.order_actual_financials;
 return <section className="rounded-lg border p-5 space-y-4"><h2 className="text-lg font-semibold">Actual order costs &amp; net profit</h2>
 <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[['Customer payment',a?.stripe_received_cents??null],['Customer refunds',a?.stripe_refunded_cents??null],['Printful total (including shipping)',f.actualCosts],['Stripe transaction fees',f.fees],['Customer tax liability',a?.tax_liability_cents??null],['Owner share before processing fees',f.gross],['Processing fees charged to owner',f.ownerFees],['Unpaid owner fees for review',f.feeShortfall],['Net owner earnings / unreversed transfers',f.feePending?null:Math.max(f.earnings,f.transferred)],['VeryMerch net profit',f.net]].map(([label,value])=><div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-xl font-semibold">{value===null?'Pending':money(value as number)}</dd></div>)}</dl>
 {a?.printful_error&&<p className="text-sm">{a.printful_error}</p>}{a?.stripe_error&&<p className="text-sm">{a.stripe_error}</p>}
 {!a?.checked_at?<p>Awaiting financial sync.</p>:<p className="text-xs text-muted-foreground">Last financial check: {new Date(a.checked_at).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</p>}
 {a?.stripe_livemode===false&&<p>Stripe test-mode payment — not real payment proceeds.</p>}
 <p className="text-sm text-muted-foreground">Customer payments less refunds, Stripe transaction fees, customer tax, Printful’s reported total and the owner’s share. Costs are refreshed automatically and can change during fulfillment. This is order net profit before general business overhead.</p>
 </section>;
}
