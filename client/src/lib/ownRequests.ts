import { useEffect, useState } from "react";
import type { QuoteItem, StatusStep } from "@shared/enquiry";
import type { PublicOrder } from "@shared/order";
import { post } from "./post";
import { shows } from "./settings";

/** A visitor's own request, as the server shows it to them. */
export type OwnRequest = {
  reference: string;
  kind: "quote" | "contact";
  firstName: string;
  received: string;
  subject: string;
  items: QuoteItem[];
  step: StatusStep;
  quote: { number: string; sentAt: string } | null;
  cancelled: { at: string; reason: string } | null;
  canCancel: boolean;
  order: PublicOrder | null;
};
export type ListedRequest = OwnRequest & { link: string };
export type OwnRequests = { email: string; requests: ListedRequest[] };

/**
 * Proof that this browser's visitor confirmed their email address. It lasts a
 * day (server/enquiries/emailCode.ts), so they are not asked for a code for
 * every request they look at.
 */
const KEY = "oprl-track";
export const trackSession = {
  get(): string {
    try {
      return localStorage.getItem(KEY) || "";
    } catch {
      return "";
    }
  },
  set(value: string) {
    try {
      if (value) localStorage.setItem(KEY, value);
      else localStorage.removeItem(KEY);
    } catch {
      /* private browsing: asks for a code each time */
    }
  },
};

/** Every request of a visitor who confirmed their address: undefined while loading, null when they have not. */
export function useOwnRequests() {
  const [own, setOwn] = useState<OwnRequests | null | undefined>(() => (shows("track") && trackSession.get() ? undefined : null));
  useEffect(() => {
    if (own !== undefined) return;
    let live = true;
    post<OwnRequests>("/api/track/list", { session: trackSession.get() })
      .then(r => live && setOwn(r))
      .catch(() => live && setOwn(null));
    return () => {
      live = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [own, setOwn] as const;
}
