import type { PrintfulOrder } from './printful-types';
export const customerStatusLabels: Record<string,string>={received:'Order received',preparing:'Preparing your order',in_production:'Being made',awaiting_design_approval:'Awaiting design approval',on_hold:'Temporarily on hold',partially_shipped:'Partially shipped',shipped:'Shipped',delivered:'Delivered',needs_attention:'Needs attention',canceled:'Canceled',refunded:'Refunded'};
export function publicOrderStatus(localStatus:string, supplier:PrintfulOrder,current="preparing"):string {
 if(localStatus==='refunded') return 'refunded';
 if(supplier.status==='canceled') return 'canceled';
 if(supplier.status==='failed') return 'needs_attention';
 if(supplier.status==='onhold'||supplier.needs_approval) return supplier.needs_approval||current==='awaiting_design_approval'?'awaiting_design_approval':'on_hold';
 const shipments=supplier.shipments??[];
 if(shipments.length && shipments.every(s=>Boolean(s.delivered_at)) && supplier.status==='fulfilled') return 'delivered';
 if(supplier.status==='partial') return 'partially_shipped';
 if(supplier.status==='fulfilled' && shipments.length>0 && shipments.every(s=>Boolean(s.shipped_at))) return 'shipped';
 if(shipments.some(s=>Boolean(s.shipped_at))) return 'partially_shipped';
 if(supplier.status==='inprocess') return 'in_production';
 if(supplier.status==='pending') return 'preparing';
 return supplier.status==='draft'?'received':current;
}
