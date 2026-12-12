"use server";

import { createClient } from "@/lib/supabase/server";
import { requireStoreOwner } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { storeSettingsValues } from "@/lib/store-settings";

export async function updateStoreSettings(formData: FormData) {
  const user = await requireStoreOwner();
  const supabase = await createClient();

  let settings;
  try {
    settings = storeSettingsValues(formData);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Invalid store details" };
  }
  const { data: store, error } = await supabase
    .from("stores")
    .update(settings)
    .eq("id", user.storeId)
    .select("slug")
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard/store/settings");
  revalidatePath(`/dashboard/admin/stores/${user.storeId}`);
  revalidatePath(`/${store.slug}`, "layout");
  return { success: true };
}
