import { useState } from "react";
import { ImagePlus, Upload } from "lucide-react";
import "./ImagePlaceholderSlot.css";

export type HomeImageSlot = {
  id: string;
  section: string;
  badge: string;
  title: string;
  description: string;
  recommendedSize: string;
  aspectRatio: string;
  targetPath: string;
  src: string;
  alt: string;
};

/**
 * Renders a homepage media slot. Displays the configured image full-bleed
 * when `slot.src` is populated, and a clearly visible upload-ready placeholder
 * frame until an image is added.
 */
export function ImagePlaceholderSlot({
  slot,
  className = "",
}: {
  slot: HomeImageSlot;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const hasImage = Boolean(slot.src?.trim()) && !failed;

  return (
    <figure
      className={`home-image-slot ${hasImage ? "is-filled" : "is-placeholder"} ${className}`.trim()}
      data-image-slot={slot.id}
      style={{ aspectRatio: slot.aspectRatio }}
    >
      {hasImage ? (
        <img
          src={slot.src}
          alt={slot.alt || slot.title}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className="home-image-placeholder-inner"
          role="img"
          aria-label={`Upload-ready image placeholder: ${slot.title} (${slot.recommendedSize})`}
        >
          <span className="home-slot-badge">
            <Upload size={12} aria-hidden="true" />
            Upload-ready · {slot.badge}
          </span>
          <span className="home-slot-icon" aria-hidden="true">
            <ImagePlus size={22} strokeWidth={1.75} />
          </span>
          <strong className="home-slot-title">{slot.title}</strong>
          <p className="home-slot-desc">{slot.description}</p>
          <div className="home-slot-specs">
            <span>{slot.recommendedSize}</span>
            <code>{slot.targetPath}</code>
          </div>
        </div>
      )}
    </figure>
  );
}
