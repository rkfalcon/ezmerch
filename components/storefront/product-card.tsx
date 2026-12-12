import { fulfillmentReadyVariants } from "@/lib/product-fulfillment";
import { productTitle } from "@/lib/product-title";
import { inStock, type SupplierStock } from "@/lib/supplier-stock";
import Link from "next/link";
import { enabledVariants, productDisplayImage } from "@/lib/product-colors";
import { Card, CardContent, CardFooter } from "@/components/ui/card";

interface ProductCardProps {
  product: {
    supplier_stock?: SupplierStock | null;
    id: string;
    title: string;
    thumbnail_url: string | null;
    variants:
      | Array<{
          variant_id: number; retail_price: string;
          color?: string | null;
          image_url?: string;
        }>
      | string;
    default_color?: string | null;
    enabled_colors?: string[] | null;
    global_enabled_colors?: string[] | null;
  };
  storeSlug: string;
}

export function ProductCard({ product, storeSlug }: ProductCardProps) {
  const allVariants: Array<{
    variant_id: number; retail_price: string;
    color?: string | null;
    image_url?: string;
  }> =
    typeof product.variants === "string"
      ? JSON.parse(product.variants)
      : product.variants;
  const variants = enabledVariants(
    fulfillmentReadyVariants(allVariants),
    product.enabled_colors,
    product.global_enabled_colors,
  );
  if (!variants.length) return null;
  const thumbnail = productDisplayImage(product);

  const prices = variants
    .map((v: { retail_price: string }) => parseFloat(v.retail_price))
    .filter((p: number) => !isNaN(p));

  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
  const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;

  const priceDisplay =
    minPrice === maxPrice
      ? `$${minPrice.toFixed(2)}`
      : `$${minPrice.toFixed(2)} - $${maxPrice.toFixed(2)}`;

  return (
    <Link href={`/${storeSlug}/products/${product.id}`}>
      <Card className="overflow-hidden pt-0 transition-all hover:border-primary/50 hover:shadow-md h-full">
        <div className="aspect-square bg-muted flex items-center justify-center">
          {thumbnail ? (
            <img
              src={thumbnail}
              alt={productTitle(product.title)}
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="text-4xl text-muted-foreground">
              {productTitle(product.title).charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        <CardContent className="pt-4">
          <h3 className="min-h-10 font-semibold leading-5 line-clamp-2">{productTitle(product.title)}</h3>
        </CardContent>
        <CardFooter>
          <p className="text-sm font-semibold">{inStock(variants, product.supplier_stock).length ? priceDisplay : "Sold out"}</p>
        </CardFooter>
      </Card>
    </Link>
  );
}
