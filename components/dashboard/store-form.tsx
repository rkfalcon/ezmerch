"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { updateStoreSettings } from "@/app/actions/store-settings";
import { createStore, updateStore } from "@/app/actions/stores";
import { LogoFileInput } from "./logo-file-input";
import { LineupLogo } from "./lineup-logo";

export interface StoreFormProps {
  adminView?: boolean;
  store?: {
    id: string;
    name: string;
    slug: string;
    website_url?: string | null;
    brand_colors: { primary: string; accent: string };
    shipping_policy: string;
    shipping_discount_cents: number | null;
    show_on_homepage?: boolean;
    claim_token?: string | null;
  };
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
}

export function StoreForm({ store, adminView = true }: StoreFormProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);
  const [name, setName] = useState(store?.name ?? "");
  const [slug, setSlug] = useState(store?.slug ?? "");
  const [logoReady, setLogoReady] = useState(false);
  const [createdStoreId, setCreatedStoreId] = useState<string | null>(null);

  const isEditing = !!store;

  async function handleSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    setSuccess(false);

    formData.set("shippingPolicy", "passthrough");
    formData.set("shippingDiscountCents", "0");

    try {
      const result = !adminView
        ? await updateStoreSettings(formData)
        : isEditing
        ? await updateStore(store.id, formData)
        : await createStore(formData);

      if ("error" in result && result.error) {
        setError(result.error);
        setPending(false);
      } else if (!adminView) {
        setSuccess(true);
        setPending(false);
        router.refresh();
      } else {
        if (!isEditing && "data" in result && result.data) {
          const id = result.data.id;
          setCreatedStoreId(id);
          formData.set("storeId", id);
          const response = await fetch("/api/lineup/logo", { method: "POST", body: formData });
          const upload = await response.json();
          if (!response.ok) throw new Error(upload.error || "Could not save the logo. Upload it below to finish setup.");
          router.push(`/dashboard/admin/stores/${id}?tab=products`);
          return;
        }
        router.push("/dashboard/admin/stores");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not finish store setup. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (createdStoreId) return <div className="space-y-4">
    <p role="status">{pending ? "Your store is created. Saving your logo and starting product preparation…" : "Your store is saved. Continue with its logo and products below."}</p>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {!pending && <LineupLogo adminView storeId={createdStoreId} logoUrl={null} />}
    <Button variant="outline" onClick={() => router.push(`/dashboard/admin/stores/${createdStoreId}?tab=products`)}>View store setup</Button>
  </div>;

  return (
    <form action={handleSubmit} className="space-y-6 max-w-2xl">
      {error && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {success && <p role="status" className="text-sm text-green-700">Settings saved successfully!</p>}

      {adminView && !isEditing && <Card>
        <CardHeader><CardTitle>Store logo & initial products</CardTitle>
          <CardDescription>Upload and review the logo, just as a store owner would. We’ll automatically create the initial product lineup and show its progress after you create the store.</CardDescription></CardHeader>
        <CardContent><LogoFileInput disabled={pending} onReady={setLogoReady} /></CardContent>
      </Card>}

      <Card>
        <CardHeader>
          <CardTitle>Store Details</CardTitle>
          <CardDescription>Basic information about the store</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {adminView && <div className="space-y-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="showOnHomepage" defaultChecked={store?.show_on_homepage ?? true} />
              <span>Show on homepage</span>
            </label>
            <p className="text-sm text-muted-foreground">Include this store in Browse Stores when it has products available for sale. Turning this off keeps the direct store link accessible.</p>
          </div>}
          <div className="space-y-2">
            <Label htmlFor="name">Store Name</Label>
            <Input
              id="name"
              name="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!isEditing) setSlug(slugify(e.target.value));
              }}
              placeholder="My Awesome Store"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="websiteUrl">Header logo/name link</Label>
            <Input
              id="websiteUrl"
              name="websiteUrl"
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              defaultValue={store?.website_url ?? ""}
              placeholder="https://yourwebsite.com"
              maxLength={2000}
              aria-describedby="websiteUrl-help"
            />
            <p id="websiteUrl-help" className="text-sm text-muted-foreground">
              Where customers go when they click your logo or store name in the header. Opens in a new tab.
              Leave blank to link back to your VeryMerch storefront.
            </p>
          </div>

          {adminView && !isEditing && (
            <div className="space-y-2">
              <Label htmlFor="slug">URL Slug</Label>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">
                  verymerch.com/
                </span>
                <Input
                  id="slug"
                  name="slug"
                  value={slug}
                  onChange={(e) => setSlug(slugify(e.target.value))}
                  placeholder="my-store"
                  required
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Branding</CardTitle>
          <CardDescription>Colors for the store&apos;s storefront</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="primaryColor">Primary Color</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="primaryColor"
                  name="primaryColor"
                  type="color"
                  defaultValue={store?.brand_colors?.primary ?? "#000000"}
                  className="h-10 w-16 p-1"
                />
                <Input
                  type="text"
                  defaultValue={store?.brand_colors?.primary ?? "#000000"}
                  className="font-mono text-sm"
                  onChange={(e) => {
                    const colorInput = document.getElementById("primaryColor") as HTMLInputElement;
                    if (colorInput) colorInput.value = e.target.value;
                  }}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="accentColor">Accent Color</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="accentColor"
                  name="accentColor"
                  type="color"
                  defaultValue={store?.brand_colors?.accent ?? "#3b82f6"}
                  className="h-10 w-16 p-1"
                />
                <Input
                  type="text"
                  defaultValue={store?.brand_colors?.accent ?? "#3b82f6"}
                  className="font-mono text-sm"
                  onChange={(e) => {
                    const colorInput = document.getElementById("accentColor") as HTMLInputElement;
                    if (colorInput) colorInput.value = e.target.value;
                  }}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Shipping</CardTitle></CardHeader>
        <CardContent>Customers pay the full shipping cost at checkout. Shipping is separate from the 70/30 merchandise profit split.</CardContent>
      </Card>

      <div className="flex gap-3">
        <Button type="submit" disabled={pending || (adminView && !isEditing && !logoReady)}>
          {pending
            ? isEditing
              ? "Saving..."
              : "Creating..."
            : isEditing
              ? "Save Changes"
              : "Create Store & Generate Products"}
        </Button>
        {adminView && <Button
          type="button"
          variant="outline"
          onClick={() => router.push("/dashboard/admin/stores")}
        >
          Cancel
        </Button>}
      </div>
    </form>
  );
}
