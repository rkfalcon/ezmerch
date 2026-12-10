import test from 'node:test';
import assert from 'node:assert/strict';
import {adminOrderFinancials,summarizeAdmin,financialMetric,type AdminFinancialOrder} from '../lib/admin-financials';
const order:AdminFinancialOrder={id:'1',store_id:'s',stores:{name:'Store',slug:'store'},created_at:'2026-12-10',customer_email:'buyer@example.com',status:'fulfilling',subtotal_cents:19700,total_cents:21819,platform_fee_cents:15230,order_tracking:null,owner_earnings:{production_cost_cents:13314,owner_cents:4470,status:'transferred',transferred_cents:4470,reversed_cents:0}};
test('platform retained is split into production costs and VeryMerch profit share',()=>{
 const f=adminOrderFinancials(order);assert.equal(f.production,13314);assert.equal(f.profit,1916);assert.equal(f.sales,f.production!+f.profit!+f.earnings);assert.equal(f.transferred,4470);
});
test('unrecorded historical costs are flagged rather than counted as zero cost profit',()=>{
 const totals=summarizeAdmin([order,{...order,id:'2',owner_earnings:null}]);assert.equal(totals.sales,39400);assert.equal(totals.earnings,8940);assert.equal(totals.production,13314);assert.equal(totals.profit,1916);assert.equal(totals.uncosted,1);
});
test('refunds remove merchandise profit while transfer reversals and deadlines are reflected',()=>{
 const refunded=adminOrderFinancials({...order,status:'refunded',owner_earnings:{...order.owner_earnings!,status:'refunded',owner_cents:0,reversed_cents:4470}});assert.equal(refunded.profit,0);assert.equal(refunded.sales,0);assert.equal(refunded.transferred,0);
 const expired=adminOrderFinancials({...order,owner_earnings:{...order.owner_earnings!,status:'expired',owner_cents:0,transferred_cents:0}});assert.equal(expired.profit,6386);
});
test('negative margins remain visible, zero costs are known, and report keys are allowlisted',()=>{
 assert.equal(adminOrderFinancials({...order,owner_earnings:{...order.owner_earnings!,production_cost_cents:20000}}).profit,-4770);
 assert.equal(adminOrderFinancials({...order,owner_earnings:{...order.owner_earnings!,production_cost_cents:0}}).production,0);
 assert.equal(financialMetric('profit'),'profit');assert.equal(financialMetric('toString'),'sales');assert.equal(financialMetric('arbitrary'),'sales');
});
