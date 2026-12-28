import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy, MapPin, Navigation, Phone } from "lucide-react";
import { prefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import { phoneHref, siteSettings } from "@/lib/settings";
import "./ContactMap.css";

const SPOT: [number, number] = [12.9703, 80.18997];
const NAME = "Oprl Biosciences Pvt. Ltd.";
const ADDRESS =
  "2nd, 3/5, 3rd Cross Street, Vigneshwara Nagar, Ullagaram, Madipakkam, Chennai – 600091";
const MAPS_URL = `https://www.google.com/maps?q=${SPOT.join(",")}`;
const DIRECTIONS_URL = `https://www.google.com/maps/dir/?api=1&destination=${SPOT.join(",")}`;

const PIN = `<span class="cm-pin"><svg viewBox="0 0 40 52" aria-hidden="true"><path d="M20 1C9.5 1 1 9.4 1 19.8 1 33.6 20 51 20 51s19-17.4 19-31.2C39 9.4 30.5 1 20 1Z"/><circle cx="20" cy="19.5" r="7.5"/></svg></span>`;

/** Copies text; the second way is for pages without clipboard access (plain http). */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = document.createElement("textarea");
    box.value = text;
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.append(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  }
}

/**
 * Office location: contact panel beside a real map (Leaflet with
 * OpenStreetMap, no key needed). The map loads only when it is nearly on
 * screen. The mouse wheel and one-finger swipes always scroll the page; zoom
 * with the buttons or a pinch, move with the mouse or two fingers.
 */
export function ContactMap() {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [copied, setCopied] = useState<"" | "yes" | "no">("");

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let gone = false;
    let remove = () => {};
    let timer = 0;

    const load = async () => {
      try {
        const [{ default: L }] = await Promise.all([
          import("leaflet"),
          import("leaflet/dist/leaflet.css"),
        ]);
        if (gone) return;
        const still = prefersReducedMotion();
        const map = L.map(el, {
          center: SPOT,
          zoom: 16,
          scrollWheelZoom: false,
          dragging: !window.matchMedia("(pointer: coarse)").matches,
          zoomAnimation: !still,
          fadeAnimation: !still,
          markerZoomAnimation: !still,
        });
        remove = () => map.remove();
        map.attributionControl.setPrefix(false);
        let shown = false;
        const fail = () => {
          if (!shown && !gone) setState("failed");
        };
        timer = window.setTimeout(fail, 10000);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
        })
          .on("tileload", () => {
            if (shown || gone) return;
            shown = true;
            window.clearTimeout(timer);
            setState("ready");
          })
          // "load" also fires when every tile failed.
          .on("load", fail)
          .addTo(map);
        L.marker(SPOT, {
          icon: L.divIcon({ className: "cm-marker", html: PIN, iconSize: [40, 52], iconAnchor: [20, 51] }),
          title: NAME,
          alt: NAME,
        })
          .on("click", () => window.open(MAPS_URL, "_blank", "noopener"))
          .addTo(map);
      } catch {
        if (!gone) setState("failed");
      }
    };

    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        load();
      },
      { rootMargin: "300px 0px" }
    );
    io.observe(el);
    return () => {
      gone = true;
      io.disconnect();
      window.clearTimeout(timer);
      remove();
    };
  }, []);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(""), 2200);
    return () => window.clearTimeout(t);
  }, [copied]);

  return (
    <section
      className="wrap contact-map"
      aria-label="Office location in Madipakkam, Chennai"
    >
      <div className="contact-map-box">
        <div className="contact-map-panel">
          <span className="contact-map-rating">4.9 ★ · Verified</span>
          <h2>{NAME}</h2>
          <address>
            <p>
              <MapPin size={18} aria-hidden="true" />
              <span>{ADDRESS}</span>
            </p>
            {siteSettings.phone && (
              <p>
                <Phone size={18} aria-hidden="true" />
                <a href={phoneHref}>{siteSettings.phone}</a>
              </p>
            )}
          </address>
          <div className="contact-map-actions">
            <a
              className="button contact-map-go"
              href={DIRECTIONS_URL}
              target="_blank"
              rel="noreferrer"
            >
              <Navigation size={16} aria-hidden="true" /> Get directions
            </a>
            {siteSettings.phone && (
              <a className="button contact-map-ghost" href={phoneHref}>
                <Phone size={16} aria-hidden="true" /> Call
              </a>
            )}
            <button
              type="button"
              className="button contact-map-ghost"
              onClick={async () =>
                setCopied((await copyText(`${NAME}, ${ADDRESS}`)) ? "yes" : "no")
              }
            >
              {copied === "yes" ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
              <span aria-live="polite">
                {copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy" : "Copy address"}
              </span>
            </button>
          </div>
        </div>
        <div className={`contact-map-view is-${state}`}>
          <div ref={box} className="contact-map-canvas" role="region" aria-label="Map" />
          {state === "failed" && (
            <div className="contact-map-fallback">
              <MapPin size={26} aria-hidden="true" />
              <strong>{NAME}</strong>
              <p>{ADDRESS}</p>
              <a href={MAPS_URL} target="_blank" rel="noreferrer">
                Open Google Maps <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
