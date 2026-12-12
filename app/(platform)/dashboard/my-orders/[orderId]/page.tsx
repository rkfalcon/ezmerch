import {notFound} from 'next/navigation';
import {requireAuth} from '@/lib/auth';
import {buyerOrders} from '@/lib/buyer-orders';
import {customerOrderView} from '@/lib/customer-orders';
import {OrderStatusView} from '@/components/order-status-view';
export default async function BuyerOrderPage({params}:{params:Promise<{orderId:string}>}){
 const user=await requireAuth();const {orderId}=await params;const orders=await buyerOrders(user);
 if(!orders.some(o=>o.id===orderId))notFound();const order=await customerOrderView(orderId);if(!order)notFound();return <OrderStatusView order={order}/>;
}
