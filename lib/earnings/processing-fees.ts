import type Stripe from 'stripe';
/** Read settled fee amounts, including refund fee adjustments, without moving money. */
export async function readProcessingFees(charge:Stripe.Charge,stripe:Stripe):Promise<number>{
 if(!charge.paid||!charge.captured||charge.currency!=='usd')throw new Error('Captured USD payment required for processing fees');
 async function fee(value:string|Stripe.BalanceTransaction|null){
  if(!value)throw new Error('Awaiting actual Stripe processing fee');
  const tx=typeof value==='string'?await stripe.balanceTransactions.retrieve(value):value;
  if(tx.currency!=='usd'||!Number.isSafeInteger(tx.fee))throw new Error('Processing fee requires review');
  return tx.fee;
 }
 let total=await fee(charge.balance_transaction),refunded=0;
 if(charge.amount_refunded>0){
  for await(const refund of stripe.refunds.list({charge:charge.id,limit:100,expand:['data.balance_transaction']})){
   if(refund.status==='failed'||refund.status==='canceled')continue;
   if(refund.status!=='succeeded')throw new Error('Awaiting refund settlement');
   total+=await fee(refund.balance_transaction);refunded+=refund.amount;
  }
  if(refunded!==charge.amount_refunded)throw new Error('Refund processing fees require reconciliation');
 }
 if(total<0||!Number.isSafeInteger(total))throw new Error('Processing fee requires review');
 return total;
}
