/** Details a product on the site can be missing, in the order worth fixing. */
export const GAPS = ["images", "price", "description", "stock", "hsn", "brochure", "seo"] as const;
export type Gap = (typeof GAPS)[number];
