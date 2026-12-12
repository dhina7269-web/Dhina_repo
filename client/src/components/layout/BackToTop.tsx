import { ArrowUpRight } from "lucide-react";
import { useScrolledPast } from "@/lib/modernUi";
import "./BackToTop.css";

export function BackToTop() {
  const show = useScrolledPast(600);
  return (
    <button
      type="button"
      className={show ? "to-top show" : "to-top"}
      aria-label="Back to top"
      tabIndex={show ? 0 : -1}
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "auto"
            : "smooth",
        })
      }
    >
      <ArrowUpRight size={20} style={{ transform: "rotate(-45deg)" }} />
    </button>
  );
}
