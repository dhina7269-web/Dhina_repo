import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dna,
  FlaskConical,
  Layers,
  Lightbulb,
  Rows3,
  ScanLine,
  Search,
  SlidersHorizontal,
  TestTubes,
  X,
} from "lucide-react";
import { useLocation } from "wouter";
import { PageIntro } from "@/components/PageIntro";
import { ProductCard } from "@/components/ProductCard";
import { useSearchSuggest } from "@/components/SearchSuggest";
import { slug, products, cats, brand, productPath } from "@/lib/catalog";
import { priceValue } from "@/lib/catalogueCore";
import { rupees } from "@/lib/priceScale";
import { meta } from "@/lib/meta";
import { matchesSearch, refineOptions } from "@/lib/productSearch";
import { PAGE_SEO, categorySeo } from "@shared/seo.mjs";
import { saveListState, savedListState } from "@/lib/scrollMemory";
import { visitSearch } from "@/lib/visits";
import { PriceRange, type PriceLimits } from "./PriceRange";
import "./ProductsPage.css";

const ANY_PRICE: PriceLimits = { min: null, max: null };
const PRICES = products.map(priceValue).filter(n => n > 0);
const LOWEST = PRICES.length ? Math.min(...PRICES) : 0;
const HIGHEST = PRICES.length ? Math.max(...PRICES) : 0;

const FEATURED_CATEGORIES = [
  { category: "Elisa Kit", label: "ELISA Kits", Icon: TestTubes },
  { category: "DNA Extraction Kit", label: "DNA Extraction", Icon: Dna },
  {
    category: "Horizontal Gel Electrophoresis Equipment",
    label: "Gel Electrophoresis",
    Icon: Rows3,
  },
  { category: "Biotech Kit", label: "Biotech Kits", Icon: FlaskConical },
  {
    category: "UV Transilluminator",
    label: "UV Transilluminator",
    Icon: Lightbulb,
  },
  { category: "Blotting Apparatus", label: "Blotting Apparatus", Icon: Layers },
  { category: "GEL DOC System", label: "GEL DOC System", Icon: ScanLine },
] as const;

function buildPageList(
  page: number,
  total: number
): Array<number | "ellipsis"> {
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
  const seo = initialCategory
    ? categorySeo(initialCategory, cats.find(c => c.name === initialCategory)?.items[0]?.categoryDescription)
    : PAGE_SEO["/products"];
  meta(seo.title, seo.description, true);
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(
    typeof window !== "undefined" ? window.location.search : ""
  );
  const [saved] = useState(savedListState);
  const [query, setQuery] = useState(saved?.query ?? (params.get("q") || "")),
    [cat, setCat] = useState(saved?.cat ?? (initialCategory || "")),
    [br, setBr] = useState(saved?.br ?? ""),
    [sort, setSort] = useState(saved?.sort ?? "featured"),
    [limits, setLimits] = useState<PriceLimits>(saved?.price ?? ANY_PRICE),
    [page, setPage] = useState(saved?.page ?? 1),
    [filtersOpen, setFiltersOpen] = useState(false),
    [catFilter, setCatFilter] = useState(""),
    [heroSearchGone, setHeroSearchGone] = useState(false);
  const catalogRef = useRef<HTMLElement>(null);
  const heroSearchRef = useRef<HTMLFormElement>(null);
  const heroInputRef = useRef<HTMLInputElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);

  // The pinned bar gets its own search field once the one in the hero has
  // scrolled away.
  useEffect(() => {
    const el = heroSearchRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) =>
        setHeroSearchGone(
          !entry.isIntersecting && entry.boundingClientRect.top < 200
        ),
      { rootMargin: "-90px 0px 0px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Close the filter panel with Escape or a click anywhere else.
  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFiltersOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (!toolsRef.current?.contains(e.target as Node)) setFiltersOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [filtersOpen]);

  useEffect(() => {
    saveListState({ query, cat, br, sort, page, price: limits });
  }, [query, cat, br, sort, page, limits]);

  useEffect(() => {
    if (initialCategory && window.location.hash) {
      const h = slug(decodeURIComponent(window.location.hash.slice(1)));
      const match = products.find(
        p => p.category === initialCategory && slug(p.name) === h
      );
      if (match) setLocation(productPath(match));
    }
  }, [initialCategory, setLocation]);

  const qNorm = query.trim().toLowerCase();
  const priced = limits.min !== null || limits.max !== null;
  const inPrice = (p: (typeof products)[number]) => {
    const n = priceValue(p);
    return n > 0 && n >= (limits.min ?? 0) && n <= (limits.max ?? Infinity);
  };
  // The counts say what a click would show, so they respect the price too.
  const refine = refineOptions(priced ? products.filter(inPrice) : products, qNorm, cat, br);
  const searchFound = refine.found > 0 || products.some(p => matchesSearch(p, qNorm));
  // What the search finds on its own, whatever the other filters are.
  useEffect(() => {
    if (qNorm) visitSearch(qNorm, products.filter(p => matchesSearch(p, qNorm)).length);
  }, [qNorm]);
  const refineCats = cats.filter(c => refine.categories.has(c.name));
  const brands = [...refine.brands.keys()].sort();
  let list = products.filter(
    p =>
      (!cat || p.category === cat) &&
      (!br || brand(p) === br) &&
      (!priced || inPrice(p)) &&
      matchesSearch(p, qNorm)
  );
  if (sort === "price-low")
    list = [...list].sort(
      (a, b) =>
        (priceValue(a) || Infinity) -
        (priceValue(b) || Infinity)
    );
  if (sort === "price-high")
    list = [...list].sort(
      (a, b) =>
        priceValue(b) - priceValue(a)
    );
  if (sort === "name")
    list = [...list].sort((a, b) => a.name.localeCompare(b.name));

  const per = 24,
    total = Math.ceil(list.length / per);
  const safePage = total > 0 ? Math.min(page, total) : 1;
  const activeCount = (cat ? 1 : 0) + (br ? 1 : 0) + (priced ? 1 : 0) + (qNorm ? 1 : 0);
  const visibleCats = refineCats.filter(
    c =>
      !catFilter.trim() ||
      c.name.toLowerCase().includes(catFilter.trim().toLowerCase())
  );

  const featuredCards = FEATURED_CATEGORIES.map(item => ({
    ...item,
    count: cats.find(c => c.name === item.category)?.items.length ?? 0,
  })).filter(item => item.count > 0);

  const scrollToCatalog = () => {
    if (!catalogRef.current) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const top =
      catalogRef.current.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({
      top: Math.max(0, top),
      behavior: reduced ? "auto" : "smooth",
    });
  };

  // The grid already follows the search; "See all" also lifts the filters that
  // the suggestions do not look at, then goes down to it.
  const suggest = useSearchSuggest(heroInputRef, query, () => {
    setCat("");
    setBr("");
    setLimits(ANY_PRICE);
    setPage(1);
    scrollToCatalog();
  });

  const goToPage = (nextPage: number) => {
    setPage(nextPage);
    scrollToCatalog();
  };

  const description = initialCategory
    ? cats.find(c => c.name === initialCategory)?.items[0]
        ?.categoryDescription || "Browse products in this category."
    : "Search the product range by name, category, catalogue number or brand.";

  return (
    <main
      className={`products-main has-catalog${filtersOpen ? " is-refining" : ""}`}
    >
      <PageIntro
        eyebrow={initialCategory ? "CATEGORY" : "PRODUCT DIRECTORY"}
        title={initialCategory || "Explore the catalogue"}
        body={description}
        banner={{
          file: "/images/products-hero-poster.webp",
          video: "/videos/products-hero.mp4",
          ready: true,
          position: "50% 50%",
          mobilePosition: "50% 50%",
        }}
      >
        <div className="ps-intro-tools">
          <form
            ref={heroSearchRef}
            className="ps-search"
            role="search"
            onSubmit={e => {
              e.preventDefault();
              scrollToCatalog();
            }}
          >
            <input
              type="search"
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Product, category, catalogue no."
              aria-label="Search products"
              ref={heroInputRef}
              {...suggest.inputProps}
            />
            {suggest.panel}
            <select
              value={cat}
              onChange={e => {
                setCat(e.target.value);
                setPage(1);
              }}
              aria-label="Category"
            >
              <option value="">All categories</option>
              {cats.map(c => (
                <option key={c.slug} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="submit" aria-label="Search">
              <Search size={19} aria-hidden="true" />
            </button>
          </form>
          <div className="ps-hero-actions">
            <button
              type="button"
              className="ps-main-btn"
              onClick={() => {
                setFiltersOpen(true);
                scrollToCatalog();
              }}
            >
              Refine results
            </button>
          </div>
        </div>
      </PageIntro>

      {!initialCategory && featuredCards.length > 0 && (
        <section className="ps-cats" aria-label="Featured categories">
          <div className="ps-cats-head">
            <h2>Featured Categories</h2>
            <span>Quick jump across key lab lines</span>
          </div>
          <div className="ps-tiles">
            {featuredCards.map(({ category, label, Icon, count }) => {
              const active = cat === category;
              return (
                <button
                  key={category}
                  type="button"
                  className={active ? "ps-tile is-active" : "ps-tile"}
                  aria-pressed={active}
                  onClick={() => {
                    setCat(active ? "" : category);
                    setPage(1);
                    setFiltersOpen(false);
                  }}
                >
                  <Icon size={30} strokeWidth={1.4} aria-hidden="true" />
                  <strong>{label}</strong>
                  <small>{count} products</small>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section ref={catalogRef} className="catalog-layout">
        <div
          ref={toolsRef}
          className={heroSearchGone ? "ps-bar has-search" : "ps-bar"}
        >
          <h2 className="results-count">
            {list.length} {list.length === 1 ? "product" : "products"}
            {activeCount === 0 && (
              <>
                {" "}
                <span>·</span> {cats.length} categories
              </>
            )}
          </h2>
          <label className="ps-bar-search" inert={!heroSearchGone}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Product, category, catalogue no."
              aria-label="Search products"
            />
          </label>
          <button
            type="button"
            className="ps-bar-btn"
            aria-expanded={filtersOpen}
            aria-controls="product-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span className="filter-label-desktop">Refine results</span>
            <span className="filter-label-mobile">Filters ({activeCount})</span>
            <ChevronDown size={15} className="ps-chevron" aria-hidden="true" />
          </button>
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
          <div
            id="product-filters"
            className={filtersOpen ? "ps-filters open" : "ps-filters"}
            inert={!filtersOpen}
          >
            {!searchFound ? (
              <div className="filter-none">
                <p>
                  Nothing to refine: no product matches “{query.trim()}”.
                </p>
                <button
                  type="button"
                  className="filter-clear-all"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                >
                  Clear search
                </button>
              </div>
            ) : (
              <>
                {HIGHEST > LOWEST && (
                  <PriceRange
                    lowest={LOWEST}
                    highest={HIGHEST}
                    value={limits}
                    count={list.length}
                    onChange={next => {
                      setLimits(next);
                      setPage(1);
                    }}
                  />
                )}
                <div className="filter-group is-category">
                  <div className="filter-head">
                    Category<em>{refineCats.length}</em>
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
                        All categories<small>{refine.allCategories}</small>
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
                        <small>{refine.categories.get(c.name)}</small>
                      </button>
                    ))}
                    {visibleCats.length === 0 && (
                      <div className="filter-empty">No categories match</div>
                    )}
                  </div>
                </div>
                <div className="filter-group is-brand">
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
                      All brands<small>{refine.allBrands}</small>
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
                        <small>{refine.brands.get(b)}</small>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="filter-note">
                  All product details are shown as supplied in the catalogue.
                  Missing source details are not inferred.
                </div>
              </>
            )}
          </div>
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
            {priced && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setLimits(ANY_PRICE);
                  setPage(1);
                }}
              >
                Price:{" "}
                {limits.min === null
                  ? `up to ${rupees(limits.max ?? HIGHEST)}`
                  : limits.max === null
                    ? `from ${rupees(limits.min)}`
                    : `${rupees(limits.min)} – ${rupees(limits.max)}`}{" "}
                <X size={13} aria-hidden="true" />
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
                setLimits(ANY_PRICE);
                setPage(1);
              }}
            >
              Clear all
            </button>
          </div>
        )}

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
                setLimits(ANY_PRICE);
                setPage(1);
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
