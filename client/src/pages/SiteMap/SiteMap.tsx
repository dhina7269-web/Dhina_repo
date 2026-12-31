import { Link } from "wouter";
import { shows } from "@/lib/settings";
import { PageIntro } from "@/components/PageIntro";
import { products, cats, catPath } from "@/lib/catalog";
import { meta } from "@/lib/meta";
import { PAGE_SEO } from "@shared/seo.mjs";

export function SiteMap() {
  meta(PAGE_SEO["/site-map"].title, PAGE_SEO["/site-map"].description, true);
  return (
    <main>
      <PageIntro
        eyebrow="SITE MAP"
        title="Explore Oprl Biosciences"
        body="Browse company information, the product catalogue and contact options."
      />
      <section className="wrap sitemap">
        <Link href="/">Home</Link>
        <Link href="/about">About</Link>
        <Link href="/products">All products ({products.length})</Link>
        {cats.map(c => (
          <Link key={c.slug} href={catPath(c.name)}>
            {c.name} ({c.items.length})
          </Link>
        ))}
        <Link href="/photos">Photos</Link>
        <Link href="/reviews">Reviews</Link>
        <Link href="/careers">Careers</Link>
        <Link href="/contact">Contact</Link>
        {shows("track") && <Link href="/track">Track your request</Link>}
        <Link href="/terms">Terms & Privacy policy</Link>
      </section>
    </main>
  );
}
