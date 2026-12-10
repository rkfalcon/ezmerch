import {orderFinancials,summarizeStore,type StoreFinancialOrder} from './store-financials';
export type AdminFinancialOrder=Omit<StoreFinancialOrder,'owner_earnings'> & {
 store_id:string;stores:{name:string;slug:string}|null;
 owner_earnings:(NonNullable<StoreFinancialOrder['owner_earnings']>&{production_cost_cents:number})|null;
};
export const financialMetrics={sales:'Merchandise sales',production:'Recorded production costs',profit:'VeryMerch profit share',earnings:'Owner earnings',transferred:'Transferred to owners’ Stripe',awaiting:'Awaiting transfer',held:'Pending setup / on hold',untracked:'Older earnings without transfer tracking'} as const;
export type FinancialMetric=keyof typeof financialMetrics;
export function adminOrderFinancials(order:AdminFinancialOrder){
 const f=orderFinancials(order);
 const paid=!['pending','failed','canceled','refunded'].includes(order.status);
 const production=paid?order.owner_earnings?.production_cost_cents??null:0;
 return {...f,production,profit:production===null?null:f.sales-production-f.earnings};
}
export function summarizeAdmin(orders:AdminFinancialOrder[]){
 const summary=summarizeStore(orders);
 return orders.reduce((s,o)=>{const f=adminOrderFinancials(o);return {...s,production:s.production+(f.production??0),profit:s.profit+(f.profit??0),uncosted:s.uncosted+(f.production===null?1:0)}},{...summary,production:0,profit:0,uncosted:0});
}
export function financialMetric(value:string|undefined):FinancialMetric{return value&&Object.hasOwn(financialMetrics,value)?value as FinancialMetric:'sales';}
