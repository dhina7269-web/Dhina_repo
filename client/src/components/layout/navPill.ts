// Sliding pill highlight for the desktop header menu.
// Sits on the current page's link and glides to whichever link is hovered
// or focused, then back. Added from outside the header component so the
// header markup itself is unchanged; it re-attaches if the header re-renders.

const DESKTOP = window.matchMedia("(min-width: 901px)");

function links(nav: HTMLElement): HTMLAnchorElement[] {
  return Array.from(nav.querySelectorAll<HTMLAnchorElement>(":scope > a"));
}

function setup(nav: HTMLElement) {
  if (nav.querySelector(":scope > .nav-pill")) return;
  const pill = document.createElement("span");
  pill.className = "nav-pill";
  pill.setAttribute("aria-hidden", "true");
  nav.prepend(pill);
  nav.classList.add("has-pill");

  let target: HTMLAnchorElement | null = null;

  // The link just clicked, until its page is open: the pill goes there at once.
  let clicked: HTMLAnchorElement | null = null;

  const current = () => clicked || links(nav).find((a) => a.getAttribute("aria-current") === "page") || null;

  const move = (a: HTMLAnchorElement | null, instant = false) => {
    links(nav).forEach((l) => l.classList.toggle("pill-on", l === a));
    target = a;
    if (!a || !DESKTOP.matches) { pill.style.opacity = "0"; return; }
    if (instant) pill.style.transition = "none";
    pill.style.width = `${a.offsetWidth}px`;
    pill.style.height = `${a.offsetHeight}px`;
    pill.style.transform = `translate(${a.offsetLeft}px, ${a.offsetTop}px)`;
    pill.style.opacity = "1";
    if (instant) { void pill.offsetWidth; pill.style.transition = ""; }
  };

  nav.addEventListener("pointerover", (e) => {
    const a = (e.target as Element).closest?.("a");
    if (a && a.parentElement === nav) move(a as HTMLAnchorElement);
  });
  nav.addEventListener("focusin", (e) => {
    const a = e.target as Element;
    if (a.tagName === "A" && a.parentElement === nav) move(a as HTMLAnchorElement);
  });
  nav.addEventListener("click", (e) => {
    const a = (e.target as Element).closest?.("a");
    if (!a || a.parentElement !== nav || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.getAttribute("aria-current") === "page") clicked = null;
    else clicked = a as HTMLAnchorElement;
    move(a as HTMLAnchorElement);
  }, true);
  nav.addEventListener("pointerleave", () => move(current()));
  nav.addEventListener("focusout", (e) => {
    if (!nav.contains(e.relatedTarget as Node)) move(current());
  });

  // Follow route changes (aria-current moves) and size changes.
  new MutationObserver(() => { clicked = null; move(current()); }).observe(nav, {
    subtree: true, attributes: true, attributeFilter: ["aria-current"],
  });
  const ro = new ResizeObserver(() => move(target ?? current(), true));
  ro.observe(nav);
  DESKTOP.addEventListener("change", () => move(current(), true));
  document.fonts?.ready.then(() => move(current(), true));

  move(current(), true);
}

function scan() {
  document.querySelectorAll<HTMLElement>(".header .nav-links").forEach(setup);
}

new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
scan();
