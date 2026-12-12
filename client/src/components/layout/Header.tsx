import { useEffect, useRef, useState } from "react";
import { ArrowRight, Menu, Search, X } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useHeaderScroll } from "@/lib/motion/useHeaderScroll";
import { navItems, extraNavItems } from "@/lib/site";
import "./Header.css";

export function Header() {
  const [open, setOpen] = useState(false),
    [searchOpen, setSearchOpen] = useState(false),
    [q, setQ] = useState("");
  const headerRef = useRef<HTMLElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const [location, go] = useLocation();
  const { scrolled, compact, hidden } = useHeaderScroll(headerRef, open || searchOpen);
  const current = (href: string) =>
    (
      href === "/"
        ? location === "/"
        : location === href || location.startsWith(`${href}/`)
    )
      ? ("page" as const)
      : undefined;
  useEffect(() => {
    setOpen(false);
    setSearchOpen(false);
  }, [location]);
  useEffect(() => {
    if (!searchOpen) return;
    mobileInputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const headerClass = [
    "header",
    scrolled && "scrolled",
    compact && "is-compact",
    hidden && "is-hidden",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <header ref={headerRef} className={headerClass}>
        <div className="nav wrap">
          <Link
            href="/"
            className="brand-lock"
            aria-label="Oprl Biosciences Home"
          >
            <img src="/images/oprl-logo.png" alt="Oprl Biosciences" />
            <span className="brand-text">
              OPRL <b>BIOSCIENCES</b>
            </span>
          </Link>
          <Link
            href="/"
            className="brand-center"
            aria-hidden="true"
            tabIndex={-1}
          >
            OPRL <b>BIOSCIENCES</b>
          </Link>
          <nav
            className={open ? "nav-links shown" : "nav-links"}
            aria-label="Main navigation"
          >
            {navItems.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                aria-current={current(href)}
                onClick={() => setOpen(false)}
              >
                {label}
              </Link>
            ))}
            <div className="nav-extra">
              {extraNavItems.map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={current(href)}
                  onClick={() => setOpen(false)}
                >
                  {label}
                </Link>
              ))}
              <Link
                className="button button-small nav-drawer-cta"
                href="/contact#enquiry"
                onClick={() => setOpen(false)}
              >
                Request quote <ArrowRight size={15} />
              </Link>
            </div>
          </nav>
          <form
            className="nav-search"
            onSubmit={e => {
              e.preventDefault();
              go(`/products?q=${encodeURIComponent(q)}`);
              setOpen(false);
            }}
          >
            <Search size={16} />
            <input
              aria-label="Search products"
              placeholder="Search catalogue"
              value={q}
              onChange={e => setQ(e.target.value)}
            />
            <button aria-label="Submit search">
              <ArrowRight size={16} />
            </button>
          </form>
          <Link className="button" href="/contact#enquiry">
            Request quote
          </Link>
          <div className="mobile-header-actions">
            <button
              type="button"
              className="icon-toggle search-toggle"
              aria-expanded={searchOpen}
              aria-label={searchOpen ? "Close search" : "Search products"}
              onClick={() => {
                const next = !searchOpen;
                setSearchOpen(next);
                if (next) setOpen(false);
              }}
            >
              {searchOpen ? <X size={19} /> : <Search size={19} />}
            </button>
            <button
              type="button"
              className="icon-toggle menu-toggle"
              aria-expanded={open}
              aria-label="Toggle menu"
              onClick={() => {
                const next = !open;
                setOpen(next);
                if (next) setSearchOpen(false);
              }}
            >
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {searchOpen && (
          <div className="mobile-search-bar">
            <form
              className="wrap mobile-search-form"
              onSubmit={e => {
                e.preventDefault();
                go(`/products?q=${encodeURIComponent(q)}`);
                setSearchOpen(false);
              }}
            >
              <Search size={17} aria-hidden="true" />
              <input
                ref={mobileInputRef}
                aria-label="Search products"
                placeholder="Search products, categories or cat. no."
                value={q}
                onChange={e => setQ(e.target.value)}
              />
              <button type="submit" className="button button-small">
                Search
              </button>
              <button
                type="button"
                className="mobile-search-close"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
              >
                <X size={18} />
              </button>
            </form>
          </div>
        )}
      </header>
    </>
  );
}
