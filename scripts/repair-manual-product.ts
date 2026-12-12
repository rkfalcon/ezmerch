import { writeFileSync, existsSync } from "node:fs";
import { createAdminClient } from "../lib/supabase/admin";
import { connectManualProduct } from "../lib/manual-product";
import { readStock } from "../lib/lineup/availability";
import { PrintfulClient } from "../lib/lineup/printful";
import { quoteCheckoutCosts } from "../lib/checkout-costs";
async function main() {
  const id = process.argv[2],
    placement = process.argv[3];
  if (!id || !placement)
    throw Error(
      "Usage: repair-manual-product <product UUID> <placement> [--apply]",
    );
  const db = createAdminClient();
  const { data: p, error } = await db
    .from("products")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw error;
  if (p.template_id)
    throw Error("Use the template generation workflow for this product.");
  if (!existsSync(`/tmp/manual-product-${id}-before.json`))
    writeFileSync(`/tmp/manual-product-${id}-before.json`, JSON.stringify(p), {
      mode: 0o600,
      flag: "wx",
    });
  const { data: connection, error: ce } = await db
    .from("fulfillment_connection")
    .select("*")
    .eq("id", true)
    .single();
  if (ce || connection.paused) throw Error("Fulfillment unavailable");
  const client = new PrintfulClient(fetch, connection.store_id);
  const variants =
    typeof p.variants === "string" ? JSON.parse(p.variants) : p.variants;
  if (!process.argv.includes("--apply")) {
    console.log({
      id,
      title: p.title,
      variants: variants.length,
      placement,
      dryRun: true,
    });
    return;
  }
  const connected = await connectManualProduct(
    {
      id: p.id,
      title: p.title,
      designUrl: p.thumbnail_url,
      placement,
      variants,
    },
    client,
  );
  const stock = await readStock(connected.catalogProductId, "dtg", client);
  const representative = connected.variants.find((v) =>
    stock.available.includes(v.variant_id),
  );
  if (!representative) throw Error("No available variant");
  const quote = await quoteCheckoutCosts(
    {
      name: "VeryMerch validation",
      address1: "19749 Dearborn St",
      city: "Chatsworth",
      state_code: "CA",
      country_code: "US",
      zip: "91311",
    },
    [{ printfulSyncVariantId: representative.sync_variant_id, quantity: 1 }],
    client,
  );
  if (quote.productionCostCents >= Number(representative.retail_price) * 100)
    throw Error("Production cost exceeds retail price");
  const { error: save } = await db
    .from("products")
    .update({
      variants: connected.variants,
      printful_sync_product_id: connected.printful_sync_product_id,
      supplier_stock: stock,
    })
    .eq("id", id)
    .eq("updated_at", p.updated_at)
    .select("id")
    .single();
  if (save) throw save;
  console.log({
    id,
    title: p.title,
    syncProduct: connected.printful_sync_product_id,
    variants: connected.variants.length,
    available: connected.variants.filter((v) =>
      stock.available.includes(v.variant_id),
    ).length,
    quote,
    noOrderCreated: true,
  });
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
