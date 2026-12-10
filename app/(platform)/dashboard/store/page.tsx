import {storeFinancialOrders} from '@/lib/store-financial-orders';
import {StoreFinancialSummary} from '@/components/dashboard/store-financial-summary';
import { redirect } from "next/navigation";
import { requireStoreOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function StoreOverviewPage() {
  const user = await requireStoreOwner();
  const supabase = await createClient();

  const { data: store } = await supabase
    .from("stores")
    .select("*")
    .eq("owner_id", user.id)
    .eq("id", user.storeId)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!store || (store.onboarding_started_at && !store.selling_enabled))
    redirect("/dashboard/onboarding");

  const orders=await storeFinancialOrders(store.id);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{store?.name}</h1>
          <p className="text-muted-foreground font-mono text-sm">
            verymerch.com/{store?.slug}
          </p>
        </div>
        {store?.stripe_account_id ? (
          <Badge variant="default">Stripe Connected</Badge>
        ) : (
          <Link href="/dashboard/store/connect">
            <Button variant="outline" size="sm">
              Connect Stripe
            </Button>
          </Link>
        )}
      </div>

      <StoreFinancialSummary orders={orders}/>
      <Link className="inline-block underline mb-6" href="/dashboard/store/earnings">View earnings, transfers and payout setup</Link>

      <div className="grid gap-4 md:grid-cols-2">
        <Link href="/dashboard/store/products">
          <Card className="hover:shadow-md transition-shadow cursor-pointer">
            <CardHeader>
              <CardTitle className="text-base">Products</CardTitle>
              <CardDescription>
                Manage your store&apos;s products
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/dashboard/store/orders">
          <Card className="hover:shadow-md transition-shadow cursor-pointer">
            <CardHeader>
              <CardTitle className="text-base">Orders</CardTitle>
              <CardDescription>View and manage orders</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/dashboard/store/settings">
          <Card className="hover:shadow-md transition-shadow cursor-pointer">
            <CardHeader>
              <CardTitle className="text-base">Settings</CardTitle>
              <CardDescription>
                Update store branding and shipping
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/dashboard/store/connect">
          <Card className="hover:shadow-md transition-shadow cursor-pointer">
            <CardHeader>
              <CardTitle className="text-base">Stripe Connect</CardTitle>
              <CardDescription>Manage your payout settings</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>
    </div>
  );
}
