import { NextResponse } from "next/server";
import { getUserWithRole } from "@/lib/auth";
import { connectManualProduct } from "@/lib/manual-product";
import { readStock } from "@/lib/lineup/availability";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const user = await getUserWithRole();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Only admins and store owners can create products
  if (!user.isAdmin && !user.isStoreOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const { storeId, title, description, variants, designFileUrl, placement } =
    body;

  // If store owner, verify they own the store
  if (!user.isAdmin) {
    const supabase = await createClient();
    const { data: store } = await supabase
      .from("stores")
      .select("owner_id")
      .eq("id", storeId)
      .single();

    if (!store || store.owner_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  try {
    const id = crypto.randomUUID();
    const connected = await connectManualProduct({
      id,
      title,
      variants,
      designUrl: designFileUrl,
      placement,
    });
    const stock = await readStock(connected.catalogProductId, connected.technique);
    const { data: product, error } = await createAdminClient()
      .from("products")
      .insert({
        id,
        store_id: storeId,
        title,
        description,
        variants: connected.variants,
        printful_sync_product_id: connected.printful_sync_product_id,
        supplier_stock: stock,
        thumbnail_url: designFileUrl,
        published: false,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(product);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create product";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
