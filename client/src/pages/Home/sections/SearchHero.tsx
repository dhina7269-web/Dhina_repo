import { useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { useLocation } from "wouter";

export function SearchHero() {
  const [q, setQ] = useState(""),
    [, go] = useLocation();
  return (
    <form
      className="hero-search"
      onSubmit={e => {
        e.preventDefault();
        go(`/products?q=${encodeURIComponent(q)}`);
      }}
    >
      <Search />
      <input
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder="Search products, categories or catalogue numbers"
      />
      <button className="button">
        Search catalogue <ArrowRight size={16} />
      </button>
    </form>
  );
}
