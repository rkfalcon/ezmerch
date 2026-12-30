"use server";

import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { validateSlug } from "@/lib/reserved-slugs";
import { storeSettingsValues } from "@/lib/store-settings";
import { revalidatePath } from "next/cache";

export async function createStore(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  let settings;
  try {
    settings = storeSettingsValues(formData);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Invalid store details" };
  }
  const slug = (formData.get("slug") as string).toLowerCase().trim();

  // Validate slug
  const slugValidation = validateSlug(slug);
  if (!slugValidation.valid) {
    return { error: slugValidation.error };
  }

  // Check slug uniqueness
  const { data: existing } = await supabase
    .from("stores")
    .select("id")
    .eq("slug", slug)
    .single();

  if (existing) {
    return { error: "A store with this slug already exists" };
  }

  const { data, error } = await supabase
    .from("stores")
    .insert({
      ...settings,
      show_on_homepage: formData.get("showOnHomepage") === "on",
      slug,
    })
    .select()
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  revalidatePath("/dashboard/admin/stores");
  return { data };
}

export async function updateStore(storeId: string, formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  let settings;
  try {
    settings = storeSettingsValues(formData);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Invalid store details" };
  }

  const { data: store, error } = await supabase
    .from("stores")
    .update({
      ...settings,
      show_on_homepage: formData.get("showOnHomepage") === "on",
    })
    .eq("id", storeId)
    .select("slug")
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  revalidatePath("/dashboard/admin/stores");
  revalidatePath(`/dashboard/admin/stores/${storeId}`);
  revalidatePath("/dashboard/store/settings");
  revalidatePath(`/${store.slug}`, "layout");
  return { success: true };
}
