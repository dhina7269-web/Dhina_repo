import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { X, ZoomIn } from "lucide-react";
import "./ZoomPhoto.css";

/** The lens floats this far above a finger, so the hand does not cover it. */
const FINGER_GAP = 100;

/**
 * The large product photo with a round microscope lens. With a mouse the lens
 * follows the pointer over the picture. On a touch screen the button turns it
 * on and a finger moves it (until then the page scrolls over the photo as
 * usual). From the keyboard, the button turns it on and the arrow keys move it.
 */
export function ZoomPhoto({ src, alt }: { src: string; alt: string }) {
  const img = useRef<HTMLImageElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const big = useRef<HTMLImageElement>(null);
  const at = useRef({ x: 0, y: 0 });
  const [on, setOn] = useState(false);

  /** Where the picture itself is inside its box (object-fit: contain). */
  const picture = () => {
    const el = img.current;
    if (!el?.naturalWidth) return null;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const w = el.clientWidth - pad * 2;
    const h = el.clientHeight - pad * 2;
    const k = Math.min(w / el.naturalWidth, h / el.naturalHeight);
    const pw = el.naturalWidth * k;
    const ph = el.naturalHeight * k;
    // Up to the photo's own sharpness and a little over, never less than twice.
    const zoom = Math.min(3, Math.max(2, 1.3 / k));
    return { left: pad + (w - pw) / 2, top: pad + (h - ph) / 2, pw, ph, zoom };
  };

  const hide = () => lens.current?.classList.remove("is-on");

  /** Shows the point x, y (within the photo box) in the middle of the lens. */
  const look = (x: number, y: number, lift = 0, keepInside = false) => {
    const pic = picture();
    const l = lens.current;
    const b = big.current;
    if (!pic || !l || !b) return;
    let px = x - pic.left;
    let py = y - pic.top;
    if (keepInside) {
      px = Math.min(pic.pw, Math.max(0, px));
      py = Math.min(pic.ph, Math.max(0, py));
    } else if (px < 0 || py < 0 || px > pic.pw || py > pic.ph) return hide();
    at.current = { x: px + pic.left, y: py + pic.top };
    const r = l.offsetWidth / 2;
    l.style.transform = `translate3d(${at.current.x - r}px, ${at.current.y - r - lift}px, 0)`;
    b.style.width = `${pic.pw * pic.zoom}px`;
    b.style.height = `${pic.ph * pic.zoom}px`;
    // clientLeft: the picture starts inside the lens's rim.
    b.style.transform = `translate3d(${r - l.clientLeft - px * pic.zoom}px, ${r - l.clientTop - py * pic.zoom}px, 0)`;
    l.classList.add("is-on");
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("button")) return e.pointerType === "mouse" ? hide() : undefined;
    const mouse = e.pointerType === "mouse";
    if (!mouse && !on) return;
    const box = e.currentTarget.getBoundingClientRect();
    look(e.clientX - box.left, e.clientY - box.top, mouse ? 0 : FINGER_GAP, !mouse);
  };

  const toggle = () => {
    if (on) {
      hide();
      setOn(false);
      return;
    }
    const el = img.current;
    if (!el) return;
    look(el.clientWidth / 2, el.clientHeight / 2, 0, true);
    setOn(true);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!on) return;
    const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
    if (step) {
      e.preventDefault();
      look(at.current.x + step[0] * 24, at.current.y + step[1] * 24, 0, true);
    } else if (e.key === "Escape") toggle();
  };

  return (
    <div
      className={on ? "detail-main-image zp is-zooming" : "detail-main-image zp"}
      onPointerDown={onMove}
      onPointerMove={onMove}
      onPointerLeave={e => {
        if (e.pointerType !== "mouse") return;
        hide();
        setOn(false);
      }}
    >
      <img ref={img} src={src} alt={alt} draggable={false} />
      <div className="zp-lens" ref={lens} aria-hidden="true">
        <img ref={big} src={src} alt="" draggable={false} />
      </div>
      <button
        type="button"
        className="zp-button"
        aria-pressed={on}
        aria-label={on ? "Close zoom" : "Zoom in on the photo"}
        onClick={toggle}
        onKeyDown={onKeyDown}
      >
        {on ? <X size={18} aria-hidden="true" /> : <ZoomIn size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
