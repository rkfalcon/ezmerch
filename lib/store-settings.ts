import { onboardingDetails } from './onboarding/validation';

/** Fields shared by owner settings and admin store creation/editing. */
export function storeSettingsValues(formData: FormData) {
  const {name,websiteUrl} = onboardingDetails(formData.get('name'),formData.get('websiteUrl'));
  return {
    name,
    website_url: websiteUrl,
    brand_colors: {
      primary: (formData.get('primaryColor') as string) || '#000000',
      accent: (formData.get('accentColor') as string) || '#3b82f6',
    },
    shipping_policy: (formData.get('shippingPolicy') as string) || 'passthrough',
    shipping_discount_cents: formData.get('shippingDiscountCents')
      ? parseInt(formData.get('shippingDiscountCents') as string,10) : null,
  };
}
