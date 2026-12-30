import test from 'node:test';
import assert from 'node:assert/strict';
import {customerShipments,readCustomerShipments,safeTrackingUrl} from '../lib/customer-shipments';
import type {PrintfulShipment} from '../lib/printful-types';

test('projects every package without leaking supplier fields or claiming a label has shipped',()=>{
 const shipments=[{id:2,carrier:'UPS',tracking_number:'B',tracking_url:'https://www.ups.com/track?tracknum=B',shipped_at:10,delivered_at:20,internal_cost:42},{id:1,carrier:'USPS',tracking_number:'A',tracking_url:'https://tools.usps.com/go/TrackConfirmAction?tLabels=A',shipped_at:null},{id:3,status:'outstock',tracking_number:'',tracking_url:'',shipped_at:null}] as unknown as PrintfulShipment[];
 const projected=customerShipments(shipments);
 assert.equal(projected.length,2);assert.equal(projected[0].status,'tracking_available');assert.equal(projected[1].status,'delivered');
 assert.deepEqual(customerShipments([...shipments].reverse()),projected,'response ordering must not cause duplicate updates');
 assert.doesNotMatch(JSON.stringify(projected),/internal_cost|outstock|"id"/);
 assert.deepEqual(readCustomerShipments(projected),projected);
});
test('unsafe and supplier URLs are never customer tracking links',()=>{
 for(const url of ['javascript:alert(1)','data:text/html,test','https://user:pass@ups.com/','https://www.printful.com/orders/1','https://api.printful.com/1','invalid'])assert.equal(safeTrackingUrl(url),null);
 assert.equal(safeTrackingUrl('https://www.ups.com/track?tracknum=A'),'https://www.ups.com/track?tracknum=A');
 assert.equal(readCustomerShipments([{carrier:'UPS',trackingUrl:'javascript:alert(1)',secret:123}])[0].trackingUrl,null);
});
