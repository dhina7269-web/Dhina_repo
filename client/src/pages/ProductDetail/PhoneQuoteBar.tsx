import { useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Phone } from "lucide-react";
import { Link } from "wouter";
import { price, type Product } from "@/lib/catalogueCore";
import { phoneHref, siteSettings } from "@/lib/settings";
import "./PhoneQuoteBar.css";

/**
 * Phones: price, Call and Get quote at the bottom of the screen once the
 * page's own buttons have scrolled away. It leaves again once the footer, which
 * it would cover, fills half the screen. The floating buttons move up meanwhile (see the CSS).
 */
export function PhoneQuoteBar({ product, actions }: { product: Product; actions: RefObject<HTMLElement | null> }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const buttons = actions.current;
    if (!buttons) return;
    const footer = document.querySelector("footer");
    let past = false;
    let atFooter = false;
    // Both areas reach far beyond the screen: a jump down the page (Back, a hard
    // flick) would otherwise pass an element without it ever being seen.
    // 80px: the header covers the top of the screen.
    const above = new IntersectionObserver(([e]) => {
      past = !e.isIntersecting;
      setShow(past && !atFooter);
    }, { rootMargin: "-80px 0px 99999px 0px" });
    const below = new IntersectionObserver(([e]) => {
      atFooter = e.isIntersecting;
      setShow(past && !atFooter);
    }, { rootMargin: "99999px 0px -50% 0px" });
    above.observe(buttons);
    if (footer) below.observe(footer);
    return () => {
      above.disconnect();
      below.disconnect();
    };
  }, [actions]);

  useEffect(() => {
    document.documentElement.classList.toggle("has-quote-bar", show);
    return () => document.documentElement.classList.remove("has-quote-bar");
  }, [show]);

  return createPortal(
    <div className={show ? "pqb is-on" : "pqb"} role="region" aria-label="Quote for this product" inert={!show}>
      <div className="pqb-price">
        <b>{price(product).replace("Approx. ", "")}</b>
        <span>{product.price?.trim() ? "Approx. price" : product.name}</span>
      </div>
      {siteSettings.phone && (
        <a className="pqb-call" href={phoneHref} aria-label={`Call ${siteSettings.phone}`}>
          <Phone size={19} aria-hidden="true" />
        </a>
      )}
      <Link className="pqb-quote" href={`/contact?product=${encodeURIComponent(product.name)}#enquiry`}>
        Get quote <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </div>,
    document.body
  );
}
