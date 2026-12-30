/** Only variants connected to fulfillment with a valid price can be purchased. */
export function fulfillmentReadyVariants<
  T extends {
    sync_variant_id?: number;
    retail_price?: string;
    minimum_price_cents?: number;
    color?: string | null;
    artwork_pending?: boolean;
  },
>(variants: T[]): T[] {
  return variants.filter(
    (v) =>
      Number.isSafeInteger(v.sync_variant_id) &&
      v.sync_variant_id! > 0 &&
      /^\d+(\.\d{1,2})?$/.test(v.retail_price ?? "") &&
      Number(v.retail_price) > 0 &&
      Number.isSafeInteger(Math.round(Number(v.retail_price) * 100)) &&
      Math.round(Number(v.retail_price) * 100) >= (v.minimum_price_cents ?? 1),
  );
}
