export interface ActualOrderFinancials {
 printful_total_cents:number|null;printful_costs:Record<string,unknown>|null;printful_status:string|null;printful_error:string|null;
 stripe_fee_cents:number|null;stripe_net_cents:number|null;stripe_received_cents:number|null;stripe_refunded_cents:number|null;stripe_livemode:boolean|null;stripe_error:string|null;tax_liability_cents:number|null;
 checked_at:string|null;printful_checked_at:string|null;stripe_checked_at:string|null;
}
export function dollarsToCents(value:unknown):number|null{
 if(typeof value!=='string'&&typeof value!=='number')return null;
 if(!/^\d+(\.\d{1,2})?$/.test(String(value)))return null;
 const cents=Math.round(Number(value)*100);return Number.isSafeInteger(cents)?cents:null;
}
export function actualNetProfit(actual:ActualOrderFinancials|null|undefined,ownerEarnings:number,ownerTransferred:number){
 if(!actual||actual.printful_error||actual.stripe_error||actual.printful_total_cents===null||actual.stripe_fee_cents===null||actual.stripe_net_cents===null||actual.tax_liability_cents===null)return null;
 // An owner share still owed is an expense; a transfer awaiting reversal remains an expense too.
 return actual.stripe_net_cents-actual.tax_liability_cents-actual.printful_total_cents-Math.max(ownerEarnings,ownerTransferred);
}
