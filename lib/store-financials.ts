export interface StoreFinancialOrder {
 id:string;created_at:string;customer_email:string;status:string;subtotal_cents:number;total_cents:number;platform_fee_cents:number;
 order_tracking:unknown;
 owner_earnings:{owner_cents:number;status:string;transferred_cents:number;reversed_cents:number}|null;
}
export const earningLabels:Record<string,string>={pending:'Awaiting payout setup',eligible:'Awaiting transfer',transferred:'Transferred to Stripe',expired:'Setup deadline passed',refunded:'Refunded',disputed:'On hold',no_margin:'No earnings',legacy:'Transfer status unavailable',unpaid:'Not paid'};
export function orderFinancials(order:StoreFinancialOrder){
 const paid=!['pending','failed','canceled','refunded'].includes(order.status);
 const ledger=order.owner_earnings;
 const earnings=paid?Math.max(0,ledger?.owner_cents??order.subtotal_cents-order.platform_fee_cents):0;
 const transferred=ledger?Math.max(0,ledger.transferred_cents-ledger.reversed_cents):0;
 const state=ledger?.status??(paid?'legacy':order.status==='refunded'?'refunded':'unpaid');
 return {sales:paid?order.subtotal_cents:0,earnings,transferred,state,
  awaiting:state==='eligible'?Math.max(0,earnings-transferred):0,
  held:['pending','disputed'].includes(state)?Math.max(0,earnings-transferred):0,
  untracked:state==='legacy'?earnings:0};
}
export function summarizeStore(orders:StoreFinancialOrder[]){
 return orders.reduce((s,o)=>{const f=orderFinancials(o);return {orders:s.orders+1,sales:s.sales+f.sales,earnings:s.earnings+f.earnings,transferred:s.transferred+f.transferred,awaiting:s.awaiting+f.awaiting,held:s.held+f.held,untracked:s.untracked+f.untracked}}, {orders:0,sales:0,earnings:0,transferred:0,awaiting:0,held:0,untracked:0});
}
export const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
