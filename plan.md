# Oprl Biosciences website redesign plan

## Product and constraints

Build a responsive, static B2B catalogue and enquiry preview for Oprl Biosciences Pvt. Ltd. using the user-supplied master prompt and archive as the source of truth. There is no cart or online payment. Keep every one of the 554 products across all 46 categories, and surface the full supplied company profile, the 40 supplied reviews, and the requested Home, About, Products, category, product, Photos, Reviews, Careers, Contact, Site map, Privacy and Terms destinations.

The project remains static by the user's choice. Search, category and brand filters, sorting, pagination, product detail navigation, forms, mobile navigation, and a basic admin preview will run in the browser. Admin changes use localStorage only and are not secure, shared or durable across browsers. Forms can validate and display the missing-delivery setup notice, but must not claim that a company received an enquiry. Genuine 301 redirects, server-side lead delivery, authenticated administration, and shared product data are not possible in this deployment. Do not enable one-way server or database features.

## Design

Use a clean, modern minimalist visual system: ivory-white and cool mint surfaces, deep evergreen text, teal actions, and a restrained warm-orange accent. Pair contemporary sans typography with generous whitespace, clearer heading hierarchy, soft rounded cards, subtle shadows, and simplified dividers. Keep the product-led hero and original product photographs, but remove the rigid square/grid-heavy feel. Preserve the supplied logos; avoid trust badges, unsupported claims, the expired ISO certificate badge, and the team image pending consent.

Brand position: Chennai manufacturer and exporter of research and laboratory products for institutional buyers. Visual personality: calm, precise and contemporary. Voice: practical, precise and direct. Headline example: “Tools for the work behind every discovery.” CTA example: “Find a product” / “Request a quote”.

## Structure

- `client/src/pages/Home.tsx`: responsive public shell, page navigation and page-level content.
- `client/src/data/products.json`, `field-confirmations.json` and `home-featured.json`: source-derived products, exact-record uncertainty flags, and the archive image selection.
- `client/src/lib/catalogue.ts`: slugs, search/filter/sort helpers, product and category lookups, browser-only admin overrides.
- `client/src/pages/*`: directory, category, product-detail, About, Photos, Reviews, Careers, Contact, legal and local-only admin screens.
- `client/src/index.css`: brand tokens, layout system, responsive behavior and accessible components.
- `client/public/manus-routes.json` and `scripts/prerender.mjs`: route manifest, content-bearing static HTML, metadata, sitemap and robots output.
- `public/images/`: optimized local WebP product and facility images; original logos retained.

## Requirements and source handling

Read product records directly from the attached `products.json`, never retype or fabricate them. Optimize supplied images locally, lazy-load them, use product names as alt text, and show neutral placeholders for the 14 entries without images. Show “Price on request” for the 13 missing prices; hide empty descriptions and specification sections. Keep the 481 supplied brochure URLs and available video links associated with their products. Apply the specified [TO CONFIRM] flags to doubtful product fields and repeated-name price conflicts. Clearly mark research-use-only products where the source says so.

Use the corrected registered/contact PIN 600091 and Private Limited Company status. Do not publish the old sole-proprietorship claim. Mark branch/factory address uncertainty. Do not claim active ISO 9001:2015 or CE/IVD compliance. Remove IndiaMART response-rate, TrustSeal, Payment Protected and Send SMS Free claims; identify the review score as “Ratings from our IndiaMART listing”. Preserve supplied contact person, phone, addresses and company identifiers. Mark the unprovided email as [TO CONFIRM]. Do not publish the team photo until consent is confirmed.

Generate content-bearing static HTML for all company, category and product routes, with per-route titles, descriptions, canonical/social metadata, Product/LocalBusiness structured data, a route manifest, sitemap and robots file. Use the user-requested origin `https://www.orangeindia.co.in` for absolute metadata; confirm the production host before go-live if it differs. Static hosting cannot guarantee real HTTP 301 redirects or 404 status behavior. Forms and the admin are browser-only previews, not delivery or shared production services.

## Delivery workflow

Use the initialized `web-db-user` project in static mode without enabling server or database. Preserve the existing development port and diagnostic registration. Produce the route manifest before further preview checks. Implement the data-driven UI and local image library, run TypeScript/build checks, then inspect the home page and representative product/category/mobile output using the project preview tools. Fix only confirmed defects. Save intended changes to canonical `origin/main` as a checkpoint; do not publish. Keep server and database disabled.
