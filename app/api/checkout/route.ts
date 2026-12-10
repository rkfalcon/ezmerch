import { saveCheckoutSnapshot } from "@/lib/checkout-snapshot";
import { fulfillmentConnection } from "@/lib/printful-connection";
import { stockTechnique } from "@/lib/lineup/catalog-techniques";
import { siteOrigin } from "@/lib/site";
import { EARNINGS_POLICY } from "@/lib/earnings/policy";
import {
  calculateOrderTax,
  taxCodeForProduct,
  type TaxItem,
} from "@/lib/stripe-tax";
import { quoteCheckoutCosts } from "@/lib/checkout-costs";
import { PrintfulClient } from "@/lib/lineup/printful";
import { NextResponse } from "next/server";
import { enabledVariants, type ColorVariant } from "@/lib/product-colors";
import { stripe } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";
import { calculateRevenueSplit } from "@/lib/revenue";
import type Stripe from "stripe";

export async function POST(request: Request) {
  const fulfillment = await fulfillmentConnection();
  if (fulfillment.paused) return NextResponse.json({error:"Checkout is briefly unavailable during a fulfillment update. Please try again shortly."},{status:503});
  const { storeId, items, shippingAddress, customerEmail } =
    await request.json();

  if (
    !storeId ||
    !Array.isArray(items) ||
    !items.length ||
    !shippingAddress ||
    !customerEmail ||
    items.some(
      (item) =>
        !item || !Number.isSafeInteger(item.quantity) || item.quantity <= 0,
    )
  ) {
    return NextResponse.json(
      { error: "Missing required fields" },
      { status: 400 },
    );
  }

  const supabase = await createClient();

  // Fetch store for revenue split
  const { data: store } = await supabase
    .from("stores")
    .select(
      "id, name, slug, claimed, stripe_account_id, selling_enabled, onboarding_started_at",
    )
    .eq("id", storeId)
    .single();

  if (!store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  if (!store.selling_enabled)
    return NextResponse.json(
      { error: "This store is getting ready to open. Please check back soon." },
      { status: 409 },
    );
  // Server-side cart validation — look up actual prices from DB
  const productIds = [
    ...new Set(items.map((i: { productId: string }) => i.productId)),
  ];
  const { data: products } = await supabase
    .from("products")
    .select(
      "id, store_id, variants, published, enabled_colors, global_enabled_colors, template_id",
    )
    .in("id", productIds)
    .eq("published", true)
    .eq("global_active", true);

  if (!products || products.length !== productIds.length) {
    return NextResponse.json(
      { error: "Some products are no longer available" },
      { status: 400 },
    );
  }

  // Validate all products belong to this store and compute subtotal from server prices
  let subtotalCents = 0;
  const validatedItems: Array<{
    productId: string;
    variantKey: string;
    quantity: number;
    priceCents: number;
    printfulSyncVariantId: number;
    fulfillmentTechnique?: string;
  }> = [];

  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product || product.store_id !== storeId) {
      return NextResponse.json(
        { error: `Product ${item.productId} does not belong to this store` },
        { status: 400 },
      );
    }

    const allVariants: ColorVariant[] =
      typeof product.variants === "string"
        ? JSON.parse(product.variants)
        : product.variants;

    if (allVariants.some((v) => `${v.variant_id}` === item.variantKey && v.artwork_pending === true)) {
      return NextResponse.json(
        { error: "This product color is being updated with new artwork. Please remove it from your cart or choose a ready color." },
        { status: 409 },
      );
    }

    const variant = enabledVariants(
      allVariants,
      product.enabled_colors,
      product.global_enabled_colors,
    ).find(
      (v: { variant_id: number }) => `${v.variant_id}` === item.variantKey,
    );

    if (!variant) {
      return NextResponse.json(
        { error: `Invalid variant ${item.variantKey}` },
        { status: 400 },
      );
    }

    const priceCents = Math.round(parseFloat(variant.retail_price) * 100);
    if (
      !Number.isSafeInteger(priceCents) ||
      priceCents <= 0 ||
      !variant.sync_variant_id
    )
      return NextResponse.json(
        { error: "This product is not ready for checkout." },
        { status: 409 },
      );
    subtotalCents += priceCents * item.quantity;

    validatedItems.push({
      productId: item.productId,
      variantKey: item.variantKey,
      quantity: item.quantity,
      priceCents,
      printfulSyncVariantId: variant.sync_variant_id ?? variant.variant_id,
      fulfillmentTechnique: variant.fulfillment_technique,
    });
  }

  if (shippingAddress.country_code && shippingAddress.country_code !== "US")
    return NextResponse.json(
      { error: "Checkout currently supports US delivery only." },
      { status: 400 },
    );
  const taxItems: TaxItem[] = [];
  // Verify the exact catalog variant immediately before creating a payment.
  try {
    const client = new PrintfulClient(fetch, fulfillment.store_id);
    const templateIds = products.map((p) => p.template_id).filter(Boolean);
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const { data: templates, error: templateError } = templateIds.length
      ? await createAdminClient()
          .from("product_templates")
          .select("id,technique,category")
          .in("id", templateIds)
      : { data: [], error: null };
    if (templateError) throw templateError;
    for (const item of validatedItems) {
      const result = await client.request<{
        variant: { in_stock: boolean };
        product: {
          is_discontinued: boolean;
          title?: string;
          techniques?: { key: string; display_name: string; is_default: boolean }[];
        };
      }>(`/products/variant/${Number(item.variantKey)}`);
      if (
        result?.variant?.in_stock !== true ||
        result?.product?.is_discontinued
      )
        return NextResponse.json(
          {
            error:
              "An item in your cart is out of stock. Please choose another size or color.",
          },
          { status: 409 },
        );
      const product = products.find((p) => p.id === item.productId)!;
      const template = templates?.find((t) => t.id === product.template_id);
      taxItems.push({
        reference: `${item.productId}:${item.variantKey}:${taxItems.length}`,
        priceCents: item.priceCents,
        quantity: item.quantity,
        taxCode: taxCodeForProduct(template?.category, result.product.title),
      });
      const technique = stockTechnique(template?.technique ?? item.fulfillmentTechnique ?? "dtg", result.product);
      if (!technique) throw new Error("Missing technique");
      const availability = await client.request<
        import("@/lib/lineup/availability").StockRow
      >(`/v2/catalog-variants/${Number(item.variantKey)}/availability?selling_region_name=usa`);
      const { availableInUSA } = await import("@/lib/lineup/availability");
      if (!availableInUSA(availability, technique))
        return NextResponse.json(
          {
            error:
              "An item is unavailable for US delivery in the selected size or color. Please update your cart.",
          },
          { status: 409 },
        );
    }
  } catch {
    return NextResponse.json(
      {
        error:
          "We couldn't confirm product availability. Please try again shortly. You have not been charged.",
      },
      { status: 503 },
    );
  }

  let productionCostCents: number;
  let finalShippingCents: number;
  let finalTaxCents: number;
  let taxCalculationId: string;
  let split: ReturnType<typeof calculateRevenueSplit>;
  try {
    const quote = await quoteCheckoutCosts(shippingAddress, validatedItems, new PrintfulClient(fetch, fulfillment.store_id));
    productionCostCents = quote.productionCostCents;
    finalShippingCents = quote.shippingCents;
  } catch {
    return NextResponse.json(
      {
        error:
          "We couldn't confirm fulfillment costs for this order. Please try again later. You have not been charged.",
      },
      { status: 503 },
    );
  }
  try {
    const tax = await calculateOrderTax(
      stripe,
      taxItems,
      shippingAddress,
      finalShippingCents,
    );
    finalTaxCents = tax.taxCents;
    taxCalculationId = tax.calculationId;
    split = calculateRevenueSplit(
      store,
      subtotalCents,
      productionCostCents,
      finalShippingCents,
      finalTaxCents,
      true,
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "We couldn't calculate the order total. Check your shipping address and try again. You have not been charged.",
      },
      { status: 503 },
    );
  }
  const totalCents = subtotalCents + finalShippingCents + finalTaxCents;

  let snapshotId: string;
  try {
    snapshotId = await saveCheckoutSnapshot(storeId, totalCents, {
      items: validatedItems.map((i) => ({
        productId: i.productId, variantKey: i.variantKey, quantity: i.quantity,
        priceCents: i.priceCents, printfulSyncVariantId: i.printfulSyncVariantId,
      })),
      shippingAddress,
    });
  } catch {
    return NextResponse.json({ error: "We couldn't prepare your order. Please try again. You have not been charged." }, { status: 503 });
  }

  // Build PaymentIntent params
  const paymentIntentParams: Stripe.PaymentIntentCreateParams = {
    amount: totalCents,
    description: `VeryMerch · ${store.name}`.slice(0, 500),
    currency: "usd",
    hooks: { inputs: { tax: { calculation: taxCalculationId } } },
    automatic_payment_methods: { enabled: true },
    metadata: {
      store_id: storeId,
      printful_store_id: fulfillment.store_id,
      store_name: store.name,
      storefront_url: `${siteOrigin}/${store.slug}`,
      customer_email: customerEmail,
      checkout_snapshot_id: snapshotId,
      subtotal_cents: subtotalCents.toString(),
      shipping_cents: finalShippingCents.toString(),
      tax_cents: finalTaxCents.toString(),
      tax_calculation_id: taxCalculationId,
      // Existing order reports subtract this value from the subtotal for owner earnings.
      platform_fee_cents: split.platformRetainedSubtotalCents.toString(),
      production_cost_cents: productionCostCents.toString(),
      owner_earnings_cents: split.ownerEarningsCents.toString(),
      platform_profit_cents: split.platformProfitCents.toString(),
      revenue_split_version: EARNINGS_POLICY,
    },
  };

  // Owner earnings are transferred separately after payment succeeds.
  try {
    const paymentIntent =
      await stripe.paymentIntents.create(paymentIntentParams);

    return NextResponse.json({
      clientSecret: paymentIntent.client_secret,
      subtotalCents,
      shippingCents: finalShippingCents,
      taxCents: finalTaxCents,
      totalCents,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Payment creation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
