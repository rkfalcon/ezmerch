import { PrintfulClient, PrintfulError } from "./lineup/printful";
import type { ColorVariant } from "./product-colors";

export async function connectManualProduct(
  input: {
    id: string;
    title: string;
    designUrl: string;
    placement: string;
    variants: ColorVariant[];
  },
  client = new PrintfulClient(),
) {
  if (!input.variants.length || !input.designUrl || !input.placement)
    throw Error("Choose variants, upload artwork, and select its placement.");
  const detail = await client.request<{ variant: { product_id: number } }>(
    `/products/variant/${input.variants[0].variant_id}`,
  );
  const catalog = await client.product(detail.variant.product_id);
  if (
    !catalog.product.files?.some(
      (f) => f.type === input.placement && f.type !== "mockup",
    )
  )
    throw Error("Choose a supported artwork placement.");
  for (const v of input.variants) {
    const cv = catalog.variants.find((c) => c.id === v.variant_id);
    if (
      !cv ||
      !/^\d+(\.\d{1,2})?$/.test(v.retail_price) ||
      Number(v.retail_price) <= Number(cv.price)
    )
      throw Error(
        "Every variant must belong to this product and be priced above its production cost.",
      );
  }
  let synced: {
    sync_product?: { id: number };
    sync_variants: { id: number; variant_id: number; synced: boolean }[];
  };
  try {
    synced = await client.request(`/store/products/@${input.id}`);
  } catch (error) {
    if (!(error instanceof PrintfulError) || error.status !== 404) throw error;
    const created = await client.request<{ id: number }>("/store/products", {
      sync_product: { name: input.title, external_id: input.id },
      sync_variants: input.variants.map((v) => ({
        variant_id: v.variant_id,
        retail_price: v.retail_price,
        files: [{ url: input.designUrl, type: input.placement }],
      })),
    });
    synced = await client.request(`/store/products/${created.id}`);
    synced.sync_product ??= { id: created.id };
  }
  const technique = input.placement.startsWith("embroidery") ? "embroidery" : "dtg";
  const variants = input.variants.map((v) => {
    const match = synced.sync_variants.find(
      (s) => s.variant_id === v.variant_id && s.synced,
    );
    if (!match)
      throw Error(
        "Printful has not finished connecting every variant. Keep this product hidden and retry.",
      );
    return { ...v, sync_variant_id: match.id, fulfillment_technique: technique };
  });
  return {
    variants,
    printful_sync_product_id: synced.sync_product!.id,
    catalogProductId: detail.variant.product_id,
    technique,
  };
}
