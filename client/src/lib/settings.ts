import settingsData from "@/data/settings.json";
import type { HideablePart } from "@shared/customerOptions";

/** Site-wide contact details, published from Admin → Content → Settings. */
export const siteSettings = settingsData as {
  phone: string;
  phoneIntl: string;
  whatsapp: string;
  email: string;
  address: string[];
  announcement?: string;
  hide?: HideablePart[];
};

/** False for a part switched off in Admin → Site content → Customer options. */
export const shows = (part: HideablePart) => !siteSettings.hide?.includes(part);

export const phoneHref = siteSettings.phoneIntl
  ? `tel:${siteSettings.phoneIntl.replace(/[^+\d]/g, "")}`
  : siteSettings.phone
    ? `tel:${siteSettings.phone.replace(/[^\d]/g, "")}`
    : "";

/** The main office address on one line. */
export const mainAddress = siteSettings.address.map(l => l.trim()).filter(Boolean).join(" ");

/** WhatsApp chat link; empty when no number is set. A plain 10-digit number is Indian. */
const waDigits = (siteSettings.whatsapp || "").replace(/\D/g, "").replace(/^0+/, "");
export const whatsappHref = waDigits
  ? `https://wa.me/${waDigits.length === 10 ? `91${waDigits}` : waDigits}`
  : "";

/** " or call 080…" for messages; empty when no phone is set. */
export const orCall = siteSettings.phone ? ` or call ${siteSettings.phone}` : "";
