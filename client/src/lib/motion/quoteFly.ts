import { quoteLinkProduct } from "@/lib/quoteLinks";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

/**
 * "Get quote": the product's photo lifts off its card and flies into its row
 * of the quote list. The click remembers the photo (rememberPhoto), and once
 * the panel has drawn the row the photo flies there (flyToRow). Whenever
 * something is missing (no photo, photo scrolled away, reduced motion) nothing
 * flies and the panel simply opens.
 */

const FLIGHT_MS = 680;
/** The photo in the row and the count react as the flying one touches down. */
const LANDING = 0.86;
const MIN_PHOTO = 60;
const MAX_START = 220;

/** Where the photo was at the click. Measured then, because opening the panel
 * locks the page's scrolling, which can shift the pinned sections of Home. */
let photo: { src: string; box: DOMRect; scrollY: number } | null = null;

const onScreen = (r: DOMRect) =>
  r.width >= MIN_PHOTO && r.height >= MIN_PHOTO &&
  r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;

/** The photo shown with this link: looked for outwards from the link, and
 * never past the point where other products' links begin. */
function photoOf(a: HTMLAnchorElement): HTMLImageElement | null {
  const name = quoteLinkProduct(a);
  for (let el = a.parentElement; el && el !== document.body; el = el.parentElement) {
    const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('a[href*="product="]'));
    if (links.some(l => { const n = quoteLinkProduct(l); return n && n !== name; })) return null;
    const img = Array.from(el.querySelectorAll("img")).find(i => i.naturalWidth > 0 && onScreen(i.getBoundingClientRect()));
    if (img) return img;
  }
  return null;
}

/** Call on the click. A hidden link is the loader repeating the first click:
 * the photo remembered from the real one is kept. */
export function rememberPhoto(a: HTMLAnchorElement) {
  if (a.hidden) return;
  const img = photoOf(a);
  photo = img && { src: img.currentSrc || img.src, box: img.getBoundingClientRect(), scrollY: window.scrollY };
}

export function flyToRow(row: HTMLElement | null | undefined, count: HTMLElement | null | undefined) {
  const shot = photo;
  photo = null;
  const thumb = row?.querySelector<HTMLElement>(".qp-thumb");
  const panel = row?.closest<HTMLElement>(".quote-sheet");
  if (!shot || !thumb || !panel || prefersReducedMotion()) return;
  // The first click waits for the panel to load; the page may have scrolled.
  const b = shot.box;
  const from = new DOMRect(b.x, b.y - (window.scrollY - shot.scrollY), b.width, b.height);
  if (!onScreen(from)) return;

  // The panel is still sliding in: aim at where the row will be once it stops.
  const t = thumb.getBoundingClientRect();
  const p = panel.getBoundingClientRect();
  const endX = document.documentElement.clientWidth - p.width + (t.left - p.left) + t.width / 2;
  const endY = t.top + t.height / 2;
  if (endY < 0 || endY > window.innerHeight) return;

  const size = Math.min(from.width, from.height, MAX_START);
  const startX = from.left + from.width / 2;
  const startY = from.top + from.height / 2;

  // Two boxes, one per direction, each with its own easing: together they
  // draw a curve. Only transform and opacity change.
  const outer = document.createElement("div");
  outer.className = "quote-fly";
  outer.setAttribute("aria-hidden", "true");
  outer.style.cssText = `left:${startX - size / 2}px;top:${startY - size / 2}px;width:${size}px;height:${size}px`;
  const inner = document.createElement("div");
  const copy = document.createElement("img");
  copy.src = shot.src;
  copy.alt = "";
  inner.append(copy);
  outer.append(inner);
  document.body.append(outer);

  const time = { duration: FLIGHT_MS, fill: "forwards" as const };
  const flight = outer.animate(
    [{ transform: "translateX(0)" }, { transform: `translateX(${endX - startX}px)` }],
    { ...time, easing: "cubic-bezier(.45, 0, .3, 1)" },
  );
  inner.animate(
    [
      { transform: "translateY(0) scale(1)" },
      { transform: `translateY(${endY - startY}px) scale(${t.width / size})` },
    ],
    // Rises a little first, then drops in.
    { ...time, easing: "cubic-bezier(.5, -.25, .35, 1)" },
  );
  inner.animate([{ opacity: 1 }, { opacity: 1, offset: LANDING }, { opacity: 0 }], time);

  // The row's own photo waits for the flying one, then settles with a small bounce.
  const land = FLIGHT_MS * LANDING;
  thumb.animate([{ opacity: 0 }, { opacity: 0 }], { duration: land });
  thumb.animate(
    [{ transform: "scale(1.16)" }, { transform: "scale(.95)", offset: 0.55 }, { transform: "scale(1)" }],
    { duration: 340, delay: land, easing: "ease-out" },
  );
  count?.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.22)", color: "#d96b27", offset: 0.4 }, { transform: "scale(1)" }],
    { duration: 420, delay: land, easing: "ease-out" },
  );
  const remove = () => outer.remove();
  flight.finished.then(remove, remove);
}
