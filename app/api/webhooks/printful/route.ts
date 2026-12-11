import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { PrintfulWebhookEvent } from "@/lib/printful-types";
import { captureDesignProofs } from "@/lib/design-proofs";
import { recordDesignApprovalHold } from "@/lib/design-approval-hold";

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function POST(request: Request) {
  const secret = process.env.PRINTFUL_ORDER_WEBHOOK_SECRET;
  if (!secret || new URL(request.url).searchParams.get("token") !== secret)
    return NextResponse.json({error:"Unauthorized"},{status:401});
  const body: PrintfulWebhookEvent = await request.json();
  if (![process.env.PRINTFUL_STORE_ID,process.env.PRINTFUL_NEXT_STORE_ID].includes(String(body.store)))
    return NextResponse.json({error:"Unknown store"},{status:401});
  const supabase = getAdminClient();

  switch (body.type) {
    case "order_put_hold_approval": {
      if (!body.data.order?.id) return NextResponse.json({error:"Missing order"},{status:400});
      await recordDesignApprovalHold(body.data.order.id, String(body.store), supabase);
      await captureDesignProofs(body.data.order.id, String(body.store), (body.data.approval_files??[]).map(f=>f.confirm_hash));
      break;
    }
    case "package_shipped": {
      const order = body.data.order;
      const shipment = body.data.shipment;
      if (!order) break;

      await supabase
        .from("orders")
        .update({
          status: "shipped",
          tracking_number: shipment?.tracking_number ?? null,
          tracking_url: shipment?.tracking_url ?? null,
        })
        .eq("printful_order_id", order.id).eq("printful_store_id", String(body.store));

      break;
    }

    case "order_failed": {
      const order = body.data.order;
      if (!order) break;

      await supabase
        .from("orders")
        .update({
          status: "fulfillment_failed",
          printful_error: `Order failed in Printful (status: ${order.status})`,
        })
        .eq("printful_order_id", order.id).eq("printful_store_id", String(body.store));

      break;
    }

    case "order_canceled": {
      const order = body.data.order;
      if (!order) break;

      await supabase
        .from("orders")
        .update({
          status: "failed",
          printful_error: "Order canceled in Printful",
        })
        .eq("printful_order_id", order.id).eq("printful_store_id", String(body.store));

      break;
    }

    case "product_synced":
    case "product_updated": {
      // Could update product data in Supabase if needed
      break;
    }
  }

  return NextResponse.json({ received: true });
}
