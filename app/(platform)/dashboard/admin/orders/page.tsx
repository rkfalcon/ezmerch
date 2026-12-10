import { createAdminClient } from "@/lib/supabase/admin";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RefundButton } from "@/components/dashboard/refund-button";
import { RetryFulfillmentButton } from "@/components/dashboard/retry-fulfillment-button";

const statusColors: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  pending: "secondary",
  paid: "default",
  fulfilling: "secondary",
  fulfillment_failed: "destructive",
  shipped: "outline",
  delivered: "outline",
  failed: "destructive",
  refunded: "secondary",
};

export default async function AdminOrdersPage({searchParams}:{searchParams:Promise<{page?:string}>}) {
  await requireAdmin();
  const query=await searchParams;
  const requested=Number(query.page);
  const page=Number.isFinite(requested)?Math.max(1,Math.floor(requested)):1;
  const offset=(page-1)*50;

  const { data: orders, count, error } = await createAdminClient()
    .from("orders")
    .select("*, stores(name, slug)",{count:"exact"})
    .order("created_at", { ascending: false }).order("id",{ascending:false}).range(offset,offset+49);
  if(error)throw new Error("Could not load orders");

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">All Orders</h1>
        <p className="text-muted-foreground">Manage orders across all stores</p>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Store</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Platform Retained</TableHead>
              <TableHead>Available actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders && orders.length > 0 ? (
              orders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell>
                    {new Date(order.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <span className="font-medium">
                      {(order.stores as { name: string })?.name}
                    </span>
                  </TableCell>
                  <TableCell>{order.customer_email}</TableCell>
                  <TableCell>
                    <Badge variant={statusColors[order.status] ?? "secondary"}>
                      {order.status.replace("_", " ")}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    ${(order.total_cents / 100).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right">
                    ${(order.platform_fee_cents / 100).toFixed(2)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link className="underline font-medium" href={`/dashboard/admin/orders/${order.id}`}>View order</Link>
                      {order.status !== "refunded" &&
                        order.stripe_payment_intent_id && (
                          <RefundButton orderId={order.id} />
                        )}
                      {order.status === "fulfillment_failed" && (
                        <RetryFulfillmentButton orderId={order.id} />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  No orders yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <nav className="flex gap-4 mt-5" aria-label="Orders pages">{page>1&&<Link className="underline" href={`?page=${page-1}`}>Previous</Link>}<span>Page {page} · {count??0} orders</span>{offset+50<(count??0)&&<Link className="underline" href={`?page=${page+1}`}>Next</Link>}</nav>
    </div>
  );
}
