import {storeFinancialOrders} from '@/lib/store-financial-orders';
import {StoreFinancialSummary} from '@/components/dashboard/store-financial-summary';
import { siteOrigin } from "@/lib/site";
import { productDisplayImage } from "@/lib/product-colors";
import { StoreSettingsForm } from "@/components/dashboard/store-settings-form";
import {
  StoreProductColorPills,
  StoreProductColorCount,
  storeProductEnabled,
  enabledProductClass,
  disabledProductClass,
} from "@/components/dashboard/product-availability";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StoreInvitation } from "@/components/dashboard/store-invitation";
import { toInvitationStore } from "@/lib/invitations/email";
import { invitationTemplate } from "@/lib/invitations/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ProductPublishToggle } from "@/components/dashboard/product-publish-toggle";
import { StoreOrderList } from "@/components/dashboard/store-order-list";
import { LineupLogo } from "@/components/dashboard/lineup-logo";
import { LineupProductPrice } from "@/components/dashboard/lineup-product-price";
import { ProductColorPreview } from "@/components/dashboard/product-color-preview";

export default async function AdminStoreDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ storeId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireAdmin();
  const { storeId } = await params;
  const supabase = await createClient();

  const { data: store } = await supabase
    .from("stores")
    .select("*")
    .eq("id", storeId)
    .single();

  if (!store) notFound();

  // Fetch products
  const { data: products } = await supabase
    .from("products")
    .select("*")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  const orders=await storeFinancialOrders(storeId);
  const totalOrders=orders.length;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{store.name}</h1>
          <p className="text-muted-foreground font-mono text-sm">
            verymerch.com/{store.slug}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {store.claimed ? (
            <Badge variant="default">Claimed</Badge>
          ) : (
            <Badge variant="secondary">Unclaimed</Badge>
          )}
          {store.stripe_account_id && (
            <Badge variant="outline">Stripe Connected</Badge>
          )}
          <Link href={`/${store.slug}`} target="_blank">
            <Button variant="outline" size="sm">
              View Storefront
            </Button>
          </Link>
        </div>
      </div>

      {!store.claimed && (
        <div className="mb-6">
          <StoreInvitation storeId={store.id} store={toInvitationStore(store, products ?? [])} template={await invitationTemplate()} origin={siteOrigin} invitations={(await createAdminClient().from("store_invitations").select("id,recipient_email,created_at,expires_at,sent_at,email_status,accepted_at,revoked_at,last_error").eq("store_id", store.id).order("created_at", {ascending:false}).limit(10)).data ?? []} />
        </div>
      )}

      <Tabs defaultValue={(await searchParams).tab === "products" || !store.logo_url ? "products" : "overview"}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="products">
            Products ({products?.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="orders">Orders ({totalOrders})</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        {/* OVERVIEW TAB */}
        <TabsContent value="overview" className="mt-6">
          <StoreFinancialSummary orders={orders}/>

          {store.claimed && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Store Owner</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p>
                  <span className="text-muted-foreground">Email:</span>{" "}
                  {store.owner_email ?? "—"}
                </p>
                <p>
                  <span className="text-muted-foreground">Claimed:</span>{" "}
                  {store.claimed_at
                    ? new Date(store.claimed_at).toLocaleString()
                    : "—"}
                </p>
                <p>
                  <span className="text-muted-foreground">Stripe:</span>{" "}
                  {store.stripe_account_id ?? "Not connected"}
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* PRODUCTS TAB */}
        <TabsContent value="products" className="mt-6">
          <LineupLogo adminView storeId={storeId} logoUrl={store.logo_url} />
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Products</h2>
            <Link href={`/dashboard/admin/stores/${storeId}/products/new`}>
              <Button size="sm">Add Product</Button>
            </Link>
          </div>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Available colors</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products && products.length > 0 ? (
                  products.map((product) => {
                    return (
                      <TableRow
                        key={product.id}
                        className={
                          storeProductEnabled(product)
                            ? enabledProductClass
                            : disabledProductClass
                        }
                      >
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-3">
                            <div>
                              <ProductColorPreview
                                product={{
                                  id: product.id,
                                  title: product.title,
                                  thumbnail_url: productDisplayImage(product),
                                }}
                              />
                              <StoreProductColorPills product={product} />
                              <div className="mt-2">
                                <LineupProductPrice
                                  productId={product.id}
                                  variants={product.variants}
                                />
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell><StoreProductColorCount product={product} /></TableCell>
                        <TableCell>
                          <ProductPublishToggle
                            productId={product.id}
                            published={product.published}
                            globalActive={product.global_active}
                          />
                        </TableCell>
                        <TableCell>
                          {new Date(product.created_at).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="text-center py-8 text-muted-foreground"
                    >
                      No products yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* ORDERS TAB */}
        <TabsContent value="orders" className="mt-6">
          <StoreOrderList orders={orders} basePath={`/dashboard/admin/stores/${storeId}/orders`}/>
        </TabsContent>

        {/* SETTINGS TAB */}
        <TabsContent value="settings" className="mt-6">
          <StoreSettingsForm store={store} adminView />
        </TabsContent>
      </Tabs>
    </div>
  );
}
