import { LineupLogo } from "./lineup-logo";
import { StoreBannerForm } from "./store-banner-form";
import { StoreForm, type StoreFormProps } from "./store-form";
import type { BannerStore } from "../storefront/store-banner";

/** Shared settings surface: additions here are available to owners and admins. */
export function StoreSettingsForm({ store, adminView = false }: {
  store: NonNullable<StoreFormProps["store"]> & BannerStore;
  adminView?: boolean;
}) {
  return <>
    <LineupLogo storeId={store.id} logoUrl={store.logo_url} adminView={adminView} />
    <StoreBannerForm store={store} />
    <StoreForm store={store} adminView={adminView} />
  </>;
}
