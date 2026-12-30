import { useEffect } from "react";
import "./siteCursor.css";

/** The website's own mouse pointer. The admin panel keeps the normal one. */
export function useSiteCursor() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const root = document.documentElement;
    root.classList.add("site-cursor");
    return () => root.classList.remove("site-cursor");
  }, []);
}
