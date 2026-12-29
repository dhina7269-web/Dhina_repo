import { useState } from "react";
import { homeContent, useDevice } from "@/lib/homeContent";
import { siteSettings } from "@/lib/settings";
import "./Announcement.css";

const KEY = "oprl-announcement-dismissed";

/**
 * The banner set under Admin → Content → Settings, for desktop and mobile apart. Closing it hides this
 * message for the rest of the visit; a new message shows again.
 */
export function Announcement() {
  const own = useDevice() === "mobile" ? homeContent.mobile?.announcement : undefined;
  const text = (own ?? siteSettings.announcement ?? "").trim();
  const [hidden, setHidden] = useState(() => {
    try {
      return typeof window !== "undefined" && window.sessionStorage.getItem(KEY) === text;
    } catch {
      return false;
    }
  });
  if (!text || hidden) return null;
  return (
    <div className="announcement" role="region" aria-label="Announcement">
      <p>{text}</p>
      <button
        type="button"
        aria-label="Close announcement"
        onClick={() => {
          try {
            window.sessionStorage.setItem(KEY, text);
          } catch {
            // Private mode: just hide it for now.
          }
          setHidden(true);
        }}
      >
        ×
      </button>
    </div>
  );
}
