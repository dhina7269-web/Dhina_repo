import { shows } from "./settings";

export const company = "Oprl Biosciences Pvt. Ltd.";
export const facts = [
  "Established 2012",
  "46 product categories",
  "Made in India",
  "Export up to 20%",
];
export const navItems: [string, string][] = [
  ["/", "Home"],
  ["/products", "Products"],
  ["/contact", "Contact"],
  ["/about", "About"],
];
export const extraNavItems: [string, string][] = [
  ["/photos", "Photos"],
  ["/reviews", "Reviews"],
  ["/careers", "Careers"],
  ...(shows("track") ? [["/track", "Track your request"] as [string, string]] : []),
];
