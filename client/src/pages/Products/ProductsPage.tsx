import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Search,
  SlidersHorizontal,
  X,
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
  imgSrc,
  catPath,
  productPath,
} from "@/lib/catalog";
import { categoryPhoto } from "@/pages/Home/homeData";
import { meta } from "@/lib/meta";
import { saveListState, savedListState } from "@/lib/scrollMemory";
import "./ProductsPage.css";

const FEATURED_CATEGORIES = [
  { category: "Elisa Kit", label: "ELISA Kits" },
  { category: "DNA Extraction Kit", label: "DNA Extraction" },
  {
    category: "Horizontal Gel Electrophoresis Equipment",
    label: "Gel Electrophoresis",
  },
  { category: "Biotech Kit", label: "Biotech Kits" },
] as const;

function buildPageList(page: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const items: Array<number | "ellipsis"> = [1];
  if (page > 3) items.push("ellipsis");
  const start = Math.max(2, page - 1);
  const end = Math.min(total - 1, page + 1);
  for (let i = start; i <= end; i++) items.push(i);
  if (page < total - 2) items.push("ellipsis");
  items.push(total);
  return items;
}

export function ProductsPage({
  initialCategory,
}: {
  initialCategory?: string;
}) {
  meta(
    initialCategory || "Products",
    "Search and browse biotech kits, ELISA kits, reagents and laboratory equipment from Oprl Biosciences."
  );
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(
    typeof window !== "undefined" ? window.location.search : ""
  );
  const [saved] = useState(savedListState);
  const [query, setQuery] = useState(saved?.query ?? (params.get("q") || "")),
    [cat, setCat] = useState(saved?.cat ?? (initialCategory || "")),
    [br, setBr] = useState(saved?.br ?? ""),
    [sort, setSort] = useState(saved?.sort ?? "featured"),
    [page, setPage] = useState(saved?.page ?? 1),
    [filtersOpen, setFiltersOpen] = useState(false),
    [catFilter, setCatFilter] = useState("");
  const catalogRef = useRef<HTMLElement>(null);
  const filtersRef = useRef<HTMLElement>(null);
  const featuredRef = useRef<HTMLDivElement>(null);

  // The featured category cards are pinned above the search bar and filter
  // panel; expose their height so those pin just below them.
  useEffect(() => {
    const el = featuredRef.current;
    const layout = catalogRef.current;
    if (!el || !layout) return;
    const update = () =>
      layout.style.setProperty("--cats-h", `${Math.ceil(el.offsetHeight)}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // On tablet/phone the closed Filters button is pinned; once opened the
  // panel returns to its place in the page, so bring it into view under the
  // pinned search bar.
  useEffect(() => {
    const el = filtersRef.current;
    if (!filtersOpen || !el || !window.matchMedia("(max-width: 900px)").matches)
      return;
    const search = document.querySelector(".catalog-search");
    const offset = search ? search.getBoundingClientRect().bottom + 10 : 90;
    const top = el.getBoundingClientRect().top;
    if (top < offset || top > window.innerHeight * 0.6) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({
        top: Math.max(0, top + window.scrollY - offset),
        behavior: reduced ? "auto" : "smooth",
      });
    }
  }, [filtersOpen]);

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
  const qNorm = query.trim().toLowerCase();
  let list = products.filter(
    p =>
      (!cat || p.category === cat) &&
      (!br || brand(p) === br) &&
      (!qNorm ||
        `${p.name} ${p.category} ${sku(p)} ${brand(p)}`
          .toLowerCase()
          .includes(qNorm))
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
  if (sort === "name")
    list = [...list].sort((a, b) => a.name.localeCompare(b.name));

  const per = 24,
    total = Math.ceil(list.length / per);
  const safePage = total > 0 ? Math.min(page, total) : 1;
  const activeCount = (cat ? 1 : 0) + (br ? 1 : 0) + (qNorm ? 1 : 0);
  const visibleCats = cats.filter(
    c =>
      !catFilter.trim() ||
      c.name.toLowerCase().includes(catFilter.trim().toLowerCase())
  );

  const featuredCards = FEATURED_CATEGORIES.map((item, idx) => {
    const entry = cats.find(c => c.name === item.category);
    if (!entry) return null;
    const pick = categoryPhoto[entry.name];
    const thumb =
      (pick &&
      entry.items.some(
        p => p.mainImage === pick || (p.images || []).includes(pick)
      )
        ? pick
        : undefined) || entry.items.find(p => p.mainImage)?.mainImage;
    return {
      ...item,
      index: String(idx + 1).padStart(2, "0"),
      count: entry.items.length,
      thumbSrc: thumb ? imgSrc(thumb) : "",
    };
  }).filter((v): v is NonNullable<typeof v> => Boolean(v));

  const goToPage = (nextPage: number) => {
    setPage(nextPage);
    if (catalogRef.current && typeof window !== "undefined") {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const top =
        catalogRef.current.getBoundingClientRect().top + window.scrollY - 84;
      window.scrollTo({
        top: Math.max(0, top),
        behavior: reduced ? "auto" : "smooth",
      });
    }
  };

  return (
    <main>
      <PageIntro
        fx={initialCategory ? "bubbles" : "hexagons"}
        eyebrow={initialCategory ? "CATEGORY" : "PRODUCT DIRECTORY"}
        title={initialCategory || "Explore the catalogue"}
        body={
          initialCategory
            ? cats.find(c => c.name === initialCategory)?.items[0]
                ?.categoryDescription || "Browse products in this category."
            : "Search the product range by name, category, catalogue number or brand."
        }
        banner={
          initialCategory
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

      {!initialCategory && featuredCards.length > 0 && (
        <section
          className="wrap featured-cats"
          aria-label="Featured categories"
        >
          <div className="featured-cats-head">
            <h2>Featured Categories</h2>
            <span className="featured-cats-sub">
              Quick jump across key lab lines
            </span>
          </div>
        </section>
      )}

      <section
        ref={catalogRef}
        className={
          initialCategory
            ? "wrap catalog-layout"
            : "wrap catalog-layout has-spotlight"
        }
      >
        {!initialCategory && featuredCards.length > 0 && (
            <div className="featured-cats-grid" ref={featuredRef}>
              {featuredCards.map(item => {
                const active = cat === item.category;
                return (
                  <button
                    key={item.category}
                    type="button"
                    className={
                      active
                        ? "featured-cat-card is-active"
                        : "featured-cat-card"
                    }
                    aria-pressed={active}
                    onClick={() => {
                      setCat(active ? "" : item.category);
                      setPage(1);
                      setFiltersOpen(false);
                    }}
                  >
                    <span className="featured-cat-thumb" aria-hidden="true">
                      {item.thumbSrc ? (
                        <img src={item.thumbSrc} alt="" loading="eager" />
                      ) : (
                        <FlaskConical size={20} />
                      )}
                    </span>
                    <span className="featured-cat-copy">
                      <span className="featured-cat-idx">{item.index}</span>
                      <strong>{item.label}</strong>
                      <small>{item.count} products</small>
                    </span>
                  </button>
                );
              })}
            </div>
        )}
        <aside
          ref={filtersRef}
          className={filtersOpen ? "filters open" : "filters"}
        >
          <button
            type="button"
            className="filter-title"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span className="filter-label-desktop">Refine results</span>
            <span className="filter-label-mobile">
              Filters ({activeCount})
            </span>
            {activeCount > 0 && <i className="filter-dot" aria-hidden="true" />}
            <ChevronDown
              size={18}
              className="filter-chevron"
              aria-hidden="true"
            />
          </button>
          <div className="filter-group">
            <div className="filter-head">
              Category<em>{cats.length}</em>
            </div>
            <div className="filter-mini-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={catFilter}
                onChange={e => setCatFilter(e.target.value)}
                placeholder="Filter categories…"
                aria-label="Filter categories"
              />
              {catFilter && (
                <button
                  type="button"
                  aria-label="Clear category search"
                  onClick={() => setCatFilter("")}
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <div className="filter-list" role="group" aria-label="Category">
              {!catFilter.trim() && (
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
              )}
              {visibleCats.map(c => (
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
              {visibleCats.length === 0 && (
                <div className="filter-empty">No categories match</div>
              )}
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
              <Search size={17} aria-hidden="true" />
              <input
                value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Product, category, catalogue no."
              />
              {query && (
                <button
                  type="button"
                  className="catalog-search-clear"
                  aria-label="Clear search query"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </label>
            <select
              value={sort}
              onChange={e => {
                setSort(e.target.value);
                setPage(1);
              }}
              aria-label="Sort products"
            >
              <option value="featured">Featured order</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="name">Name: A to Z</option>
            </select>
          </div>

          <div className="results-meta">
            <div className="results-count">
              {list.length} {list.length === 1 ? "product" : "products"}
              {activeCount === 0 && (
                <>
                  {" "}
                  <span>·</span> {cats.length} categories
                </>
              )}
            </div>
            {activeCount > 0 && (
              <div className="active-filters" aria-label="Active filters">
                {cat && (
                  <button
                    type="button"
                    className="filter-chip"
                    onClick={() => {
                      setCat("");
                      setPage(1);
                    }}
                  >
                    Category: {cat} <X size={13} aria-hidden="true" />
                  </button>
                )}
                {br && (
                  <button
                    type="button"
                    className="filter-chip"
                    onClick={() => {
                      setBr("");
                      setPage(1);
                    }}
                  >
                    Brand: {br} <X size={13} aria-hidden="true" />
                  </button>
                )}
                {qNorm && (
                  <button
                    type="button"
                    className="filter-chip"
                    onClick={() => {
                      setQuery("");
                      setPage(1);
                    }}
                  >
                    “{query.trim()}” <X size={13} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="filter-clear-all"
                  onClick={() => {
                    setQuery("");
                    setCat("");
                    setBr("");
                    setPage(1);
                  }}
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          {list.length ? (
            <>
              <div className="product-grid">
                {list.slice((safePage - 1) * per, safePage * per).map(p => (
                  <ProductCard key={p.id} p={p} />
                ))}
              </div>
              {total > 1 && (
                <nav className="pagination" aria-label="Catalogue pagination">
                  <button
                    type="button"
                    className="page-nav"
                    onClick={() => goToPage(Math.max(1, safePage - 1))}
                    disabled={safePage === 1}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={16} />{" "}
                    <span className="page-nav-label">Previous</span>
                  </button>
                  <div className="page-nums">
                    {buildPageList(safePage, total).map((item, i) =>
                      item === "ellipsis" ? (
                        <span key={`e-${i}`} className="page-dots">
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          className={
                            item === safePage ? "page-btn is-active" : "page-btn"
                          }
                          aria-current={item === safePage ? "page" : undefined}
                          onClick={() => goToPage(item)}
                        >
                          {item}
                        </button>
                      )
                    )}
                  </div>
                  <button
                    type="button"
                    className="page-nav"
                    onClick={() => goToPage(Math.min(total, safePage + 1))}
                    disabled={safePage === total}
                    aria-label="Next page"
                  >
                    <span className="page-nav-label">Next</span>{" "}
                    <ChevronRight size={16} />
                  </button>
                </nav>
              )}
            </>
          ) : (
            <div className="empty-state">
              <Search />
              <h3>No matching products</h3>
              <p>Try a broader name or clear a filter.</p>
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setQuery("");
                  setCat("");
                  setBr("");
                  setPage(1);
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
