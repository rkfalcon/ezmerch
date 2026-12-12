import { fulfillmentReadyVariants } from "@/lib/product-fulfillment";
import { storefrontOrigin } from "@/lib/store-metadata";
import { StoreBanner } from "@/components/storefront/store-banner";
import { enabledVariants } from "@/lib/product-colors";
import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/storefront/product-card";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ storeSlug: string }>;
}) {
  return {
    alternates: {
      canonical: `${storefrontOrigin}/${encodeURIComponent((await params).storeSlug)}`,
    },
  };
}

export default async function StorePage({
  params,
}: {
  params: Promise<{ storeSlug: string }>;
}) {
  const { storeSlug } = await params;
  const supabase = await createClient();

  const { data: store } = await supabase
    .from("stores")
    .select(
      "id, name, slug, brand_colors, logo_url, banner_color, banner_subtitle, banner_text_color, selling_enabled",
    )
    .eq("slug", storeSlug)
    .single();

  if (!store) notFound();

  const { data: allProducts } = await supabase
    .from("products")
    .select("*")
    .eq("store_id", store.id)
    .eq("published", true)
    .eq("global_active", true)
    .order("created_at", { ascending: false });

  const products = allProducts?.filter(
    (product) =>
      enabledVariants(
        fulfillmentReadyVariants(typeof product.variants === "string"
          ? JSON.parse(product.variants)
          : product.variants),
        product.enabled_colors,
        product.global_enabled_colors,
      ).length > 0,
  );

  return (
    <div>
      <StoreBanner store={store} />

      {/* Products Grid */}
      <section
        id="products"
        aria-label="Products"
        className="container mx-auto scroll-mt-20 px-4 py-5 sm:py-8"
      >
        {products && products.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {products?.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                storeSlug={storeSlug}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-12 text-muted-foreground">
            <p>No products available yet. Check back soon!</p>
          </div>
        )}
      </section>
    </div>
  );
}
