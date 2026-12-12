import { cats } from "@/lib/catalog";
import { NotFound } from "@/pages/NotFound/NotFound";
import { ProductsPage } from "@/pages/Products/ProductsPage";

export function CategoryRoute({ slug: categorySlug }: { slug: string }) {
  const category = cats.find(c => c.slug === categorySlug);
  if (!category) return <NotFound />;
  return <ProductsPage key={category.slug} initialCategory={category.name} />;
}
