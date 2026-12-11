import test from 'node:test';
import assert from 'node:assert/strict';
import {orderFinancials,summarizeStore,type StoreFinancialOrder} from '../lib/store-financials';
const order:StoreFinancialOrder={id:'1',created_at:'2026-12-10',customer_email:'buyer@example.com',status:'fulfilling',subtotal_cents:19700,total_cents:21819,platform_fee_cents:15230,order_tracking:null,owner_earnings:null};
test('sales exclude shipping and tax, while legacy earnings do not pretend to be transferred',()=>{
 assert.deepEqual(orderFinancials(order),{feePending:false,ownerFees:0,gross:4470,feeShortfall:0,sales:19700,earnings:4470,transferred:0,state:'legacy',awaiting:0,held:0,untracked:4470});
});
test('ledger earnings override legacy estimates and distinguish holds, eligible transfers and reversals',()=>{
 const base={...order,owner_earnings:{owner_cents:3000,status:'eligible',transferred_cents:1000,reversed_cents:200}};
 const f=orderFinancials(base);assert.equal(f.earnings,3000);assert.equal(f.transferred,800);assert.equal(f.awaiting,2200);
 assert.equal(orderFinancials({...base,owner_earnings:{...base.owner_earnings,status:'disputed'}}).held,2200);
 assert.equal(orderFinancials({...base,owner_earnings:{...base.owner_earnings,status:'expired',owner_cents:0}}).earnings,0);
});
test('unpaid, canceled and refunded orders do not inflate sales or earnings',()=>{
 for(const status of ['pending','failed','canceled','refunded']){const f=orderFinancials({...order,status});assert.equal(f.sales,0);assert.equal(f.earnings,0);}
 const totals=summarizeStore([order,{...order,id:'2',status:'refunded'}]);assert.equal(totals.orders,2);assert.equal(totals.sales,19700);assert.equal(totals.earnings,4470);
});
test('all order batches are loaded beyond the first database response limit',async()=>{
 const {storeFinancialOrders}=await import('../lib/store-financial-orders');
 const source=Array.from({length:1101},(_,i)=>({...order,id:String(i)}));const offsets:number[]=[];
 const query={select(){return query},eq(column:string,value:string){assert.equal(column,'store_id');assert.equal(value,'store-1');return query},order(){return query},async range(start:number,end:number){offsets.push(start);return {data:source.slice(start,end+1),error:null}}};
 const db={from(){return query}} as unknown as Parameters<typeof storeFinancialOrders>[1];
 const rows=await storeFinancialOrders('store-1',db);assert.equal(rows.length,1101);assert.deepEqual(offsets,[0,500,1000,1101]);assert.equal(summarizeStore(rows).earnings,4470*1101);
});
