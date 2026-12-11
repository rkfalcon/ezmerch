import test from 'node:test';
import assert from 'node:assert/strict';
import { supplierStatusLabel, supplierMoney, safeExternalUrl } from '../lib/order-display';

test('supplier display distinguishes queued, manufacturing and shipment states',()=>{
 assert.equal(supplierStatusLabel('pending'),'Waiting for fulfillment');
 assert.equal(supplierStatusLabel('inprocess'),'Being fulfilled');
 assert.match(supplierStatusLabel('outstock'),/outstock/);
 assert.equal(supplierStatusLabel('future_status'),'future status');
});
test('supplier links cannot execute scripts and costs preserve zero versus missing',()=>{
 assert.equal(safeExternalUrl('javascript:alert(1)'),null);
 assert.equal(safeExternalUrl('//untrusted.example'),null);
 assert.equal(safeExternalUrl('https://www.printful.com/dashboard?order_id=123'),'https://www.printful.com/dashboard?order_id=123');
 assert.equal(supplierMoney('21.189999999999998'),'$21.19');
 assert.equal(supplierMoney('0'),'$0.00');
 assert.equal(supplierMoney(null),'Not available');
 assert.equal(supplierMoney('invalid'),'Not available');
});
