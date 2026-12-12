import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { meta } from "@/lib/meta";
import "./NotFound.css";

export function NotFound() {
  meta(
    "Page not found",
    "The requested Oprl Biosciences page could not be found."
  );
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
