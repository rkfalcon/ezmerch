"use server";

import { createClient } from "@/lib/supabase/server";
import { getUserWithRole } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { connectManualProduct } from "@/lib/manual-product";
import { readStock } from "@/lib/lineup/availability";
import { fulfillmentReadyVariants } from "@/lib/product-fulfillment";
import { lineupStoreAccess } from "@/lib/lineup/access";

export async function createProduct(formData: FormData) {
  const user = await getUserWithRole();
  if (!user || (!user.isAdmin && !user.isStoreOwner)) {
    return { error: "Unauthorized" };
  }

  const supabase = await createClient();

  const storeId = formData.get("storeId") as string;
  const title = formData.get("title") as string;
  const description = formData.get("description") as string;
  const variantsJson = formData.get("variants") as string;
  const designFileUrl = formData.get("designFileUrl") as string;
  const placement = String(formData.get("placement") ?? "");

  // Verify store ownership for non-admins
  if (!user.isAdmin) {
    const { data: store } = await supabase
      .from("stores")
      .select("owner_id")
      .eq("id", storeId)
      .single();

    if (!store || store.owner_id !== user.id) {
      return { error: "You don't have access to this store" };
    }
  }

  let connected;
  let stock;
  const id = crypto.randomUUID();
  try {
    connected = await connectManualProduct({
      id,
      title,
      designUrl: designFileUrl,
      placement,
      variants: variantsJson ? JSON.parse(variantsJson) : [],
    });
    stock = await readStock(connected.catalogProductId, connected.technique);
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Could not connect this product to fulfillment.",
    };
  }

  const { data, error } = await createAdminClient()
    .from("products")
    .insert({
      id,
      store_id: storeId,
      title,
      description,
      variants: connected.variants,
      supplier_stock: stock,
      thumbnail_url: designFileUrl || null,
      printful_sync_product_id: connected.printful_sync_product_id,
      published: false,
    })
    .select()
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/admin/stores/${storeId}`);
  revalidatePath("/dashboard/store/products");
  return { data };
}

export async function updateProduct(productId: string, formData: FormData) {
  const user = await getUserWithRole();
  if (!user || (!user.isAdmin && !user.isStoreOwner)) {
    return { error: "Unauthorized" };
  }

  const supabase = await createClient();

  const title = formData.get("title") as string;
  const description = formData.get("description") as string;
  const variantsJson = formData.get("variants") as string;
  const published = formData.get("published") === "true";

  // Verify ownership for non-admins
  if (!user.isAdmin) {
    const { data: product } = await supabase
      .from("products")
      .select("store_id, stores!inner(owner_id)")
      .eq("id", productId)
      .single();

    if (!product) {
      return { error: "Product not found" };
    }
  }

  if (published) {
    const { data: existing } = await supabase
      .from("products")
      .select("variants")
      .eq("id", productId)
      .single();
    const variants = variantsJson
      ? JSON.parse(variantsJson)
      : existing?.variants;
    const parsed =
      typeof variants === "string" ? JSON.parse(variants) : variants;
    if (!Array.isArray(parsed) || !fulfillmentReadyVariants(parsed).length)
      return { error: "Connect fulfillment variants before publishing." };
  }
  const updates: Record<string, unknown> = { title, description, published };
  if (variantsJson) {
    updates.variants = JSON.parse(variantsJson);
  }

  const { error } = await supabase
    .from("products")
    .update(updates)
    .eq("id", productId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard/admin/stores");
  revalidatePath("/dashboard/store/products");
  return { success: true };
}

export async function toggleProductPublished(
  productId: string,
  published: boolean,
) {
  const user = await getUserWithRole();
  if (!user || (!user.isAdmin && !user.isStoreOwner)) {
    return { error: "Unauthorized" };
  }

  try {
    const supabase = createAdminClient();
    const { data: product, error: lookupError } = await supabase
      .from("products")
      .select("store_id,variants,thumbnail_url,template_id,global_active")
      .eq("id", productId)
      .single();
    if (lookupError || !product) return { error: "Product not found" };
    const { store } = await lineupStoreAccess(product.store_id);
    if (published && !product.global_active)
      return { error: "This product is disabled globally by the admin" };
    const variants = typeof product.variants === "string" ? JSON.parse(product.variants) : product.variants;
    if (
      published &&
      (!product.thumbnail_url ||
        !Array.isArray(variants) ||
        !fulfillmentReadyVariants(variants).length)
    )
      return {
        error:
          "Fulfillment setup incomplete. Connect product variants before publishing.",
      };
    const { error } = await supabase
      .from("products")
      .update({ published })
      .eq("id", productId);
    if (error) return { error: error.message };
    revalidatePath(`/dashboard/admin/stores/${store.id}`);
    revalidatePath(`/dashboard/admin/stores/${store.id}/products`);
    revalidatePath("/dashboard/store/products");
    revalidatePath(`/${store.slug}`, "layout");
    return { success: true };
  } catch {
    return { error: "You cannot change this product" };
  }
}

export async function deleteProduct(productId: string) {
  const user = await getUserWithRole();
  if (!user || (!user.isAdmin && !user.isStoreOwner)) {
    return { error: "Unauthorized" };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", productId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard/admin/stores");
  revalidatePath("/dashboard/store/products");
  return { success: true };
}
