import {actualNetProfit,type ActualOrderFinancials} from './actual-order-financials';
import {orderFinancials,summarizeStore,type StoreFinancialOrder} from './store-financials';
export type AdminFinancialOrder=Omit<StoreFinancialOrder,'owner_earnings'> & {
 tax_cents?:number;order_actual_financials?:ActualOrderFinancials|null;
 store_id:string;stores:{name:string;slug:string}|null;
 owner_earnings:(NonNullable<StoreFinancialOrder['owner_earnings']>&{production_cost_cents:number})|null;
};
export const financialMetrics={sales:'Merchandise sales',actualCosts:'Printful order costs',fees:'Stripe processing fees',net:'VeryMerch net profit',earnings:'Owner earnings',transferred:'Transferred to owners’ Stripe',awaiting:'Awaiting transfer',held:'Pending setup / on hold',untracked:'Older earnings without transfer tracking'} as const;
export type FinancialMetric=keyof typeof financialMetrics;
export function adminOrderFinancials(order:AdminFinancialOrder){
 const f=orderFinancials(order);
 const paid=!['pending','failed','canceled','refunded'].includes(order.status);
 const production=paid?order.owner_earnings?.production_cost_cents??null:0;
 const actual=order.order_actual_financials;
 const actualCosts=actual&&!actual.printful_error?actual.printful_total_cents:null;
 const fees=actual&&!actual.stripe_error?actual.stripe_fee_cents:null;
 return {...f,production,profit:production===null?null:f.sales-production-f.earnings,actualCosts,fees,net:f.feePending?null:actualNetProfit(actual,f.earnings,f.transferred)};
}
export function summarizeAdmin(orders:AdminFinancialOrder[]){
 const summary=summarizeStore(orders);
 return orders.reduce((s,o)=>{const f=adminOrderFinancials(o);return {...s,production:s.production+(f.production??0),profit:s.profit+(f.profit??0),uncosted:s.uncosted+(f.production===null?1:0),actualCosts:s.actualCosts+(f.actualCosts??0),fees:s.fees+(f.fees??0),net:s.net+(f.net??0),missingCosts:s.missingCosts+(f.actualCosts===null?1:0),missingFees:s.missingFees+(f.fees===null?1:0),unreconciled:s.unreconciled+(f.net===null?1:0),testOrders:s.testOrders+(o.order_actual_financials?.stripe_livemode===false?1:0)}},{...summary,production:0,profit:0,uncosted:0,actualCosts:0,fees:0,net:0,missingCosts:0,missingFees:0,unreconciled:0,testOrders:0});
}
export function financialMetric(value:string|undefined):FinancialMetric{return value&&Object.hasOwn(financialMetrics,value)?value as FinancialMetric:'sales';}
