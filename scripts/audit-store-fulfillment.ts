import { writeFileSync } from "node:fs";
import { createAdminClient } from "../lib/supabase/admin";
import { PrintfulClient } from "../lib/lineup/printful";
import { readStock } from "../lib/lineup/availability";
import { quoteCheckoutCosts } from "../lib/checkout-costs";
import { enabledVariants, type ColorVariant } from "../lib/product-colors";
async function main() {
  const db = createAdminClient(),
    store = process.argv[2];
  if (!store) throw Error("Store ID required");
  const { data: connection } = await db
    .from("fulfillment_connection")
    .select("*")
    .eq("id", true)
    .single();
  if (!connection || connection.paused) throw Error("Fulfillment paused");
  const client = new PrintfulClient(async (url, init) => {
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const response = await fetch(url, init);
    if (response.status !== 429) return response;
    await new Promise((resolve) => setTimeout(resolve, 65000));
    return fetch(url, init);
  }, connection.store_id);
  const { data: products, error } = await db
    .from("products")
    .select("*,product_templates(catalog_product_id,technique)")
    .eq("store_id", store)
    .eq("published", true)
    .eq("global_active", true);
  if (error) throw error;
  const { data: jobs } = await db
    .from("product_generation_jobs")
    .select("template_id,state")
    .eq("store_id", store)
    .eq("status", "completed");
  const results = [];
  for (const p of products ?? []) {
    const variants: ColorVariant[] = enabledVariants(
      typeof p.variants === "string" ? JSON.parse(p.variants) : p.variants,
      p.enabled_colors,
      p.global_enabled_colors,
    );
    const failures: string[] = [];
    let available = 0;
    let quote;
    try {
      const detail = await client.request<{ variant: { product_id: number } }>(
        `/products/variant/${variants[0].variant_id}`,
      );
      const stock = await readStock(
        detail.variant.product_id,
        p.product_templates?.technique ?? "dtg",
        client,
      );
      const ready = variants.filter((v) =>
        stock.available.includes(v.variant_id),
      );
      available = ready.length;
      if (!available) failures.push("No currently available variants");
      const catalog = await client.product(detail.variant.product_id);
      const sample = [...ready].sort((a,b)=> {
        const margin=(v:ColorVariant)=>Number(v.retail_price)-Number(catalog.variants.find(c=>c.id===v.variant_id)?.price ?? Infinity);
        return margin(a)-margin(b);
      })[0];
      const job = jobs?.find((j) => j.template_id === p.template_id);
      const ids = new Set<number>([p.printful_sync_product_id].filter(Boolean));
      for (const sync of [
        ...(job?.state?.syncProducts ?? []),
        ...(job?.state?.batches ?? []).flatMap(
          (b: { syncProducts?: { sync_product: { id: number } }[] }) =>
            b.syncProducts ?? [],
        ),
      ])
        ids.add(sync.sync_product.id);
      const remote = new Map<
        number,
        {
          synced: boolean;
          variant_id: number;
          files: { type: string; status: string }[];
        }
      >();
      for (const id of ids) {
        const sp = await client.request<{
          sync_variants: {
            id: number;
            synced: boolean;
            variant_id: number;
            files: { type: string; status: string }[];
          }[];
        }>(`/store/products/${id}`);
        for (const v of sp.sync_variants) remote.set(v.id, v);
      }
      for (const v of ready) {
        const sv = remote.get(v.sync_variant_id!);
        if (
          !sv?.synced ||
          sv.variant_id !== v.variant_id ||
          !sv.files.some((f) => f.type !== "preview" && f.status === "ok")
        )
          failures.push(`${v.variant_id}: fulfillment or artwork not ready`);
      }
      if (sample?.sync_variant_id) {
        quote = await quoteCheckoutCosts(
          {
            name: "VeryMerch validation",
            address1: "19749 Dearborn St",
            city: "Chatsworth",
            state_code: "CA",
            country_code: "US",
            zip: "91311",
          },
          [{ printfulSyncVariantId: sample.sync_variant_id, quantity: 1 }],
          client,
        );
        if (quote.productionCostCents >= Number(sample.retail_price) * 100)
          failures.push("Sample production cost exceeds price");
      }
    } catch (e) {
      failures.push(e instanceof Error ? e.message : "Audit failed");
    }
    const result = {
      id: p.id,
      title: p.title,
      enabledVariants: variants.length,
      available,
      quote,
      failures,
    };
    results.push(result);
    console.log(JSON.stringify(result));
  }
  writeFileSync(
    `/tmp/store-fulfillment-${store}.json`,
    JSON.stringify(results, null, 2),
    { mode: 0o600 },
  );
  if (results.some((r) => r.failures.length)) process.exitCode = 1;
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
