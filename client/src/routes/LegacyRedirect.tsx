import { useEffect } from "react";
import { useLocation } from "wouter";
import { cats } from "@/lib/catalog";
import { NotFound } from "@/pages/NotFound/NotFound";
import { oldPageRedirects } from "@shared/seo.mjs";

/**
 * Old-site addresses. The server already redirects them
 * (server/_core/staticSite.ts); this covers hosts that cannot.
 */
export function LegacyRedirect() {
  const [, setPath] = useLocation();
  useEffect(() => {
    const old = window.location.pathname.split("/").pop() || "";
    const target = oldPageRedirects(cats)[`/${old.replace(/\.html$/i, "").toLowerCase()}.html`];
    if (target) setPath(target + window.location.hash);
  }, [setPath]);
  return <NotFound />;
}
