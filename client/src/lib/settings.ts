import settingsData from "@/data/settings.json";

/** Site-wide contact details, published from Admin → Content → Settings. */
export const siteSettings = settingsData as {
  phone: string;
  phoneIntl: string;
  whatsapp: string;
  email: string;
  address: string[];
  alertTo: string;
  announcement?: string;
};

export const phoneHref = siteSettings.phoneIntl
  ? `tel:${siteSettings.phoneIntl.replace(/[^+\d]/g, "")}`
  : siteSettings.phone
    ? `tel:${siteSettings.phone.replace(/[^\d]/g, "")}`
    : "";
