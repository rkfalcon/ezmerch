import { createAdminClient } from "../supabase/admin";
import { readStock, stockError } from "./availability";

export async function syncSupplierStock(limit = 3) {
  if (process.env.BACKGROUND_JOBS_PAUSED === "true")
    return { checked: 0, paused: true };
  const db = createAdminClient();
  const { data: templates, error } = await db
    .from("product_templates")
    .select("id,catalog_product_id,technique")
    .not("catalog_product_id", "is", null)
    .lte("stock_next_check_at", new Date().toISOString())
    .order("stock_next_check_at")
    .limit(limit);
  if (error) throw error;
  let checked = 0;
  for (const template of templates ?? []) {
    try {
      const stock = await readStock(
        template.catalog_product_id,
        template.technique,
      );
      const { error } = await db.rpc("apply_supplier_stock", {
        p_template: template.id,
        p_stock: stock,
      });
      if (error) throw error;
      checked++;
    } catch (error) {
      const { error: saveError } = await db
        .from("product_templates")
        .update({
          stock_check_error: stockError(error),
          stock_next_check_at: new Date(Date.now() + 15 * 60_000).toISOString(),
        })
        .eq("id", template.id);
      if (saveError) throw saveError;
    }
  }
  const { data: manual, error: manualError } = await db
    .from("products")
    .select("id,variants")
    .is("template_id", null)
    .not("printful_sync_product_id", "is", null)
    .lt("updated_at", new Date(Date.now() - 30 * 60_000).toISOString())
    .order("updated_at")
    .limit(limit);
  if (manualError) throw manualError;
  const { PrintfulClient } = await import("./printful");
  const client = new PrintfulClient();
  for (const product of manual ?? []) {
    const variants =
      typeof product.variants === "string"
        ? JSON.parse(product.variants)
        : product.variants;
    if (!variants?.[0]?.variant_id) continue;
    try {
      const detail = await client.request<{ variant: { product_id: number } }>(
        `/products/variant/${variants[0].variant_id}`,
      );
      const stock = await readStock(detail.variant.product_id, variants[0].fulfillment_technique ?? "dtg", client);
      const { error } = await db
        .from("products")
        .update({ supplier_stock: stock })
        .eq("id", product.id)
        .is("template_id", null);
      if (error) throw error;
      checked++;
    } catch (error) {
      console.warn("manual_product.stock_check_failed", {
        productId: product.id,
        error: stockError(error),
      });
      const { error: retryError } = await db
        .from("products")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", product.id);
      if (retryError) throw retryError;
    }
  }
  return { checked };
}

/** Keep newly added catalog products covered without replacing the signing keys. */
export async function refreshStockSubscription() {
  if (process.env.BACKGROUND_JOBS_PAUSED === "true") return;
  if (!process.env.PRINTFUL_STOCK_WEBHOOK_SECRET) return;
  const { PrintfulClient } = await import("./printful");
  const client = new PrintfulClient();
  const config = await client.request<{
    events: {
      type: string;
      params: { name: string; value: { id: number }[] }[];
    }[];
  }>("/v2/webhooks");
  const { data, error } = await createAdminClient()
    .from("product_templates")
    .select("catalog_product_id")
    .not("catalog_product_id", "is", null);
  if (error) throw error;
  const ids = [
    ...new Set((data ?? []).map((t) => t.catalog_product_id as number)),
  ].sort((a, b) => a - b);
  const existing =
    config.events
      .find((e) => e.type === "catalog_stock_updated")
      ?.params.find((p) => p.name === "products")
      ?.value.map((p) => p.id)
      .sort((a, b) => a - b) ?? [];
  if (JSON.stringify(ids) !== JSON.stringify(existing))
    await client.request("/v2/webhooks/catalog_stock_updated", {
      url: new URL(
        "/api/webhooks/printful-stock",
        process.env.NEXT_PUBLIC_SITE_URL,
      ).href,
      params: [{ name: "products", value: ids.map((id) => ({ id })) }],
    });
}
