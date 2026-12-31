import { ArrowRight } from "lucide-react";
import { useEffect } from "react";
import { Link } from "wouter";
import { meta } from "@/lib/meta";
import { visitMissing } from "@/lib/visits";
import "./NotFound.css";

export function NotFound() {
  meta(
    "Page not found",
    "The requested Oprl Biosciences page could not be found."
  );
  // After the page itself is noted, which happens in Shell.
  useEffect(() => {
    const t = window.setTimeout(visitMissing, 50);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    // Keep missing pages out of search engines. 404.html already has this tag.
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement("meta");
      robots.name = "robots";
      document.head.appendChild(robots);
    }
    robots.content = "noindex";
    const tag = robots;
    return () => tag.remove();
  }, []);
  return (
    <main className="not-found wrap">
      <div className="eyebrow">
        <span />
        404
      </div>
      <h1>We couldn't find that page.</h1>
      <Link className="button" href="/products">
        Browse products <ArrowRight size={16} />
      </Link>
    </main>
  );
}
