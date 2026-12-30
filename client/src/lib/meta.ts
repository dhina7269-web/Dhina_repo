import { useEffect } from "react";

/** The site's public address, from SITE_URL at build time (see vite.config.ts). */
declare const __SITE_ORIGIN__: string;

/** The one address of this page: no slash at the end, as in the sitemap. */
const pagePath = () => window.location.pathname.replace(/\/+$/, "") || "/";

export function meta(title: string, description: string, rawTitle = false) {
  useEffect(() => {
    const fullTitle = rawTitle ? title : `${title} | Oprl Biosciences`;
    document.title = fullTitle;
    let d = document.querySelector('meta[name="description"]');
    if (!d) {
      d = document.createElement("meta");
      d.setAttribute("name", "description");
      document.head.appendChild(d);
    }
    d.setAttribute("content", description);
    const upsert = (selector: string, attrs: Record<string, string>) => {
      let el = document.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement("meta");
        document.head.appendChild(el);
      }
      Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
    };
    upsert('meta[property="og:title"]', {
      property: "og:title",
      content: fullTitle,
    });
    upsert('meta[property="og:description"]', {
      property: "og:description",
      content: description,
    });
    upsert('meta[property="og:url"]', {
      property: "og:url",
      content: `${__SITE_ORIGIN__}${pagePath()}`,
    });
    upsert('meta[name="twitter:card"]', {
      name: "twitter:card",
      content: "summary_large_image",
    });
    upsert('meta[name="twitter:title"]', {
      name: "twitter:title",
      content: fullTitle,
    });
    upsert('meta[name="twitter:description"]', {
      name: "twitter:description",
      content: description,
    });
    let c = document.querySelector(
      'link[rel="canonical"]'
    ) as HTMLLinkElement | null;
    if (!c) {
      c = document.createElement("link");
      c.rel = "canonical";
      document.head.appendChild(c);
    }
    c.href = `${__SITE_ORIGIN__}${pagePath()}`;
    // Product details written into the page for search engines
    // (scripts/prerender.mjs) belong only to the page the visitor arrived on.
    document
      .querySelectorAll<HTMLElement>("script[data-page]")
      .forEach(el => el.dataset.page !== pagePath() && el.remove());
  }, [title, description, rawTitle]);
}
