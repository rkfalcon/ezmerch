import type Stripe from 'stripe';
import {stripe} from './stripe';
import {createAdminClient} from './supabase/admin';
import {getOrder} from './printful';
import {dollarsToCents} from './actual-order-financials';

async function balance(value:string|Stripe.BalanceTransaction|null,client= stripe):Promise<Stripe.BalanceTransaction>{
 if(!value)throw new Error('Stripe transaction fee is not available yet.');
 const transaction=typeof value==='string'?await client.balanceTransactions.retrieve(value):value;
 if(transaction.currency!=='usd')throw new Error('Currency conversion requires financial review.');
 return transaction;
}
export async function syncActualFinancials(limit=10,deps?:{db:ReturnType<typeof createAdminClient>;client:typeof stripe;supplier:typeof getOrder}){
 const db=deps?.db??createAdminClient();const client=deps?.client??stripe;const getSupplier=deps?.supplier??getOrder;
 const {data,error}=await db.from('order_actual_financials').select('order_id,orders!inner(stripe_payment_intent_id,printful_order_id,printful_store_id,tax_cents)')
  .order('checked_at',{ascending:true,nullsFirst:true}).limit(limit);
 if(error)throw error;let checked=0;
 for(const row of data??[]){
  const order=row.orders as unknown as {stripe_payment_intent_id:string|null;printful_order_id:number|null;printful_store_id:string|null;tax_cents:number};
  const patch:Record<string,unknown>={checked_at:new Date().toISOString()};
  try{
   if(!order.printful_order_id)throw new Error('Awaiting Printful order costs.');
   const account=order.printful_store_id??process.env.PRINTFUL_STORE_ID;
   if(!account)throw new Error('Printful account unavailable.');
   const supplier=await getSupplier(order.printful_order_id,account);
   patch.printful_status=supplier.status;
   if(!['pending','inprocess','partial','fulfilled','onhold'].includes(supplier.status))throw new Error('Printful billing requires review for this order status.');
   if(supplier.costs?.currency!=='USD')throw new Error('Printful currency requires review.');
   const total=dollarsToCents(supplier.costs.total);
   if(total===null)throw new Error('Printful has not returned its full order total.');
   patch.printful_total_cents=total;patch.printful_costs=supplier.costs;patch.printful_checked_at=new Date().toISOString();patch.printful_error=null;
  }catch(error){patch.printful_error=error instanceof Error&&/^(Awaiting|Printful)/.test(error.message)?error.message:'Printful costs could not be refreshed.';}
  try{
   if(!order.stripe_payment_intent_id)throw new Error('Awaiting Stripe payment.');
   const payment=await client.paymentIntents.retrieve(order.stripe_payment_intent_id,{expand:['latest_charge.balance_transaction']});
   if(payment.transfer_data?.destination)throw new Error('Legacy destination payment requires reconciliation.');
   const charge=typeof payment.latest_charge==='string'?await client.charges.retrieve(payment.latest_charge,{expand:['balance_transaction']}):payment.latest_charge;
   if(!charge||!charge.paid||!charge.captured)throw new Error('Awaiting captured payment and processing fees.');
   if(charge.currency!=='usd')throw new Error('Currency conversion requires financial review.');
   const original=await balance(charge.balance_transaction,client);
   let fee=original.fee;let net=original.net;let refunded=0;
   // Traverse every refund; the charge's embedded refund list may be truncated.
   for await(const refund of client.refunds.list({charge:charge.id,limit:100,expand:['data.balance_transaction']})){
    if(refund.status==='failed'||refund.status==='canceled')continue;
    if(refund.status!=='succeeded')throw new Error('Refund settlement is pending.');
    const transaction=await balance(refund.balance_transaction,client);
    fee+=transaction.fee;net+=transaction.net;refunded+=refund.amount;
   }
   const disputes=await client.disputes.list({charge:charge.id,limit:1});
   if(disputes.data.length)throw new Error('Disputed payment requires reconciliation.');
   if(refunded!==charge.amount_refunded)throw new Error('Refund totals require reconciliation.');
   if(order.tax_cents>0&&refunded>0&&refunded<charge.amount)throw new Error('Partial refund tax allocation requires reconciliation.');
   patch.stripe_fee_cents=fee;patch.stripe_net_cents=net;patch.stripe_received_cents=original.amount;patch.stripe_refunded_cents=refunded;
   patch.tax_liability_cents=refunded===charge.amount?0:order.tax_cents;
   patch.stripe_livemode=charge.livemode;patch.stripe_checked_at=new Date().toISOString();patch.stripe_error=null;
  }catch(error){
   const message=error instanceof Error?error.message:'';
   patch.stripe_error=/^(Awaiting|Currency|Legacy|Refund|Disputed|Partial|Stripe transaction)/.test(message)?message:'Stripe fees could not be refreshed.';
  }
  const {error:saveError}=await db.from('order_actual_financials').update(patch).eq('order_id',row.order_id);
  if(saveError)throw saveError;checked++;
 }
 return {checked};
}
