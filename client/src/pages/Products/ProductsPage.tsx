import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { PageIntro } from "@/components/PageIntro";
import { ProductCard } from "@/components/ProductCard";
import {
  slug,
  products,
  cats,
  brand,
  sku,
  catPath,
  productPath,
} from "@/lib/catalog";
import { meta } from "@/lib/meta";
import { saveListState, savedListState } from "@/lib/scrollMemory";
import "./ProductsPage.css";

export function ProductsPage({
  initialCategory,
}: {
  initialCategory?: string;
}) {
  meta(
    initialCategory || "Products",
    "Search and browse biotech kits, ELISA kits, reagents and laboratory equipment from Oprl Biosciences."
  );
  const [location, setLocation] = useLocation();
  const params = new URLSearchParams(
    typeof window !== "undefined" ? window.location.search : ""
  );
  const [saved] = useState(savedListState);
  const [query, setQuery] = useState(saved?.query ?? (params.get("q") || "")),
    [cat, setCat] = useState(saved?.cat ?? (initialCategory || "")),
    [br, setBr] = useState(saved?.br ?? ""),
    [sort, setSort] = useState(saved?.sort ?? "featured"),
    [page, setPage] = useState(saved?.page ?? 1),
    [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => {
    saveListState({ query, cat, br, sort, page });
  }, [query, cat, br, sort, page]);
  useEffect(() => {
    if (initialCategory && window.location.hash) {
      const h = slug(decodeURIComponent(window.location.hash.slice(1)));
      const match = products.find(
        p => p.category === initialCategory && slug(p.name) === h
      );
      if (match) setLocation(productPath(match));
    }
  }, [initialCategory, setLocation]);
  const brands = [...new Set(products.map(brand).filter(Boolean))].sort();
  let list = products.filter(
    p =>
      (!cat || p.category === cat) &&
      (!br || brand(p) === br) &&
      (!query ||
        `${p.name} ${p.category} ${sku(p)} ${brand(p)}`
          .toLowerCase()
          .includes(query.toLowerCase()))
  );
  if (sort === "price-low")
    list = [...list].sort(
      (a, b) =>
        (parseFloat(a.price.replace(/,/g, "")) || Infinity) -
        (parseFloat(b.price.replace(/,/g, "")) || Infinity)
    );
  if (sort === "price-high")
    list = [...list].sort(
      (a, b) =>
        (parseFloat(b.price.replace(/,/g, "")) || 0) -
        (parseFloat(a.price.replace(/,/g, "")) || 0)
    );
  const per = 24,
    total = Math.ceil(list.length / per);
  return (
    <main>
      <PageIntro
        fx={cat ? "bubbles" : "hexagons"}
        eyebrow={cat ? "CATEGORY" : "PRODUCT DIRECTORY"}
        title={cat || "Explore the catalogue"}
        body={
          cat
            ? cats.find(c => c.name === cat)?.items[0]?.categoryDescription ||
            "Browse products in this category."
            : "Search the product range by name, category, catalogue number or brand."
        }
        banner={
          cat
            ? { file: "/images/category-hero.webp" }
            : {
                file: "/images/products-hero-poster.webp",
                video: "/videos/products-hero.mp4",
                ready: true,
                position: "50% 50%",
                mobilePosition: "50% 50%",
              }
        }
      />
      <section className="wrap catalog-layout">
        <aside className={filtersOpen ? "filters open" : "filters"}>
          <button
            type="button"
            className="filter-title"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal size={16} /> Refine results
            {(cat || br) && <i className="filter-dot" aria-hidden="true" />}
            <ChevronDown size={18} className="filter-chevron" />
          </button>
          <div className="filter-group">
            <div className="filter-head">
              Category<em>{cats.length}</em>
            </div>
            <div className="filter-list" role="group" aria-label="Category">
              <button
                type="button"
                className={!cat ? "active" : ""}
                aria-pressed={!cat}
                onClick={() => {
                  setCat("");
                  setPage(1);
                  setFiltersOpen(false);
                }}
              >
                <i />
                All categories<small>{products.length}</small>
              </button>
              {cats.map(c => (
                <button
                  type="button"
                  key={c.slug}
                  className={cat === c.name ? "active" : ""}
                  aria-pressed={cat === c.name}
                  onClick={() => {
                    setCat(cat === c.name ? "" : c.name);
                    setPage(1);
                    setFiltersOpen(false);
                  }}
                >
                  <i />
                  {c.name}
                  <small>{c.items.length}</small>
                </button>
              ))}
            </div>
          </div>
          <div className="filter-group">
            <div className="filter-head">
              Brand<em>{brands.length}</em>
            </div>
            <div className="filter-list" role="group" aria-label="Brand">
              <button
                type="button"
                className={!br ? "active" : ""}
                aria-pressed={!br}
                onClick={() => {
                  setBr("");
                  setPage(1);
                  setFiltersOpen(false);
                }}
              >
                <i />
                All brands<small>{products.length}</small>
              </button>
              {brands.map(b => (
                <button
                  type="button"
                  key={b}
                  className={br === b ? "active" : ""}
                  aria-pressed={br === b}
                  onClick={() => {
                    setBr(br === b ? "" : b);
                    setPage(1);
                    setFiltersOpen(false);
                  }}
                >
                  <i />
                  {b}
                  <small>{products.filter(p => brand(p) === b).length}</small>
                </button>
              ))}
            </div>
          </div>
          <div className="filter-note">
            All product details are shown as supplied in the catalogue. Missing
            source details are not inferred.
          </div>
        </aside>
        <div className="catalog-results">
          <div className="catalog-toolbar">
            <label className="catalog-search">
              <Search size={17} />
              <input
                value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Product, category, catalogue no."
              />
            </label>
            <select
              value={sort}
              onChange={e => setSort(e.target.value)}
              aria-label="Sort products"
            >
              <option value="featured">Featured order</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="name">Name: A to Z</option>
            </select>
          </div>
          <div className="results-count">
            {list.length} products <span>·</span> {cats.length} categories
          </div>
          {list.length ? (
            <>
              <div className="product-grid">
                {list.slice((page - 1) * per, page * per).map(p => (
                  <ProductCard key={p.id} p={p} />
                ))}
              </div>
              {total > 1 && (
                <div className="pagination">
                  <button
                    onClick={() => setPage(Math.max(1, page - 1))}
                    disabled={page === 1}
                  >
                    <ChevronLeft size={16} /> Previous
                  </button>
                  <span>
                    Page {page} of {total}
                  </span>
                  <button
                    onClick={() => setPage(Math.min(total, page + 1))}
                    disabled={page === total}
                  >
                    Next <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <Search />
              <h3>No matching products</h3>
              <p>Try a broader name or clear a filter.</p>
              <button
                className="text-link"
                onClick={() => {
                  setQuery("");
                  setCat("");
                  setBr("");
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      </section>
      <section className="wrap all-categories">
        <h2>All categories</h2>
        <div className="category-links">
          {cats.map(c => (
            <Link href={catPath(c.name)} key={c.slug}>
              {c.name}
              <span>{c.items.length}</span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
