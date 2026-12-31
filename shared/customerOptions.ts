import type { StatusStep } from "./enquiry";

/** What customers get after sending a request, switched on and off in Admin → Site content → Customer options. */
export type CustomerOptions = {
  /** Ask a new customer to confirm their email address with an emailed code. */
  emailCode: boolean;
  /** The "Track your request" page and the links to it. */
  trackPage: boolean;
  /** Customers can cancel a quote request themselves, with a reason. */
  cancel: boolean;
  /** The steps a customer is emailed about. */
  statusMails: MailedStep[];
  /** The brochure button on product pages. */
  brochure: boolean;
};

export const MAILED_STEPS = ["In progress", "Quotation sent", "Order confirmed", "Closed", "Cancelled"] as const satisfies readonly StatusStep[];
export type MailedStep = (typeof MAILED_STEPS)[number];

/** Parts of the public pages that can be switched off. */
export type HideablePart = "track" | "brochure";

/** The saved options, with everything never saved switched on. */
export function customerOptions(saved: Partial<CustomerOptions> | null | undefined): CustomerOptions {
  return { emailCode: true, trackPage: true, cancel: true, statusMails: [...MAILED_STEPS], brochure: true, ...saved };
}

export const hiddenParts = (o: CustomerOptions): HideablePart[] => [
  ...(o.trackPage ? [] : (["track"] as const)),
  ...(o.brochure ? [] : (["brochure"] as const)),
];
