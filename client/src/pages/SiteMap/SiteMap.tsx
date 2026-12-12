import { Link } from "wouter";
import { PageIntro } from "@/components/PageIntro";
import { products, cats, catPath } from "@/lib/catalog";

export function SiteMap() {
  return (
    <main>
      <PageIntro
        eyebrow="SITE MAP"
        title="Explore Oprl Biosciences"
        body="Browse company information, the product catalogue and contact options."
        banner={{ file: "/images/sitemap-hero.webp" }}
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
        <Link href="/terms">Terms</Link>
        <Link href="/privacy-policy">Privacy policy</Link>
      </section>
    </main>
  );
}
