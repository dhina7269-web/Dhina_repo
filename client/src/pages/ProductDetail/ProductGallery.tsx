import { useState } from "react";
import { ArrowUpRight, FlaskConical, Image as Photo, Play } from "lucide-react";
import { youtubeId } from "@shared/homeContent";
import { imgSrc } from "@/lib/catalog";
import { ZoomPhoto } from "./ZoomPhoto";
import "./ProductGallery.css";

/**
 * The product's photos and videos. A video plays in the photo's place;
 * nothing is loaded from YouTube until the visitor presses the button.
 */
export function ProductGallery({ name, images, videos }: { name: string; images: string[]; videos: string[] }) {
  const [active, setActive] = useState(0);
  /** The YouTube id that is playing; null shows the photo. */
  const [video, setVideo] = useState<string | null>(null);
  const ids = videos.map(youtubeId).filter((id): id is string => id !== null);

  return (
    <div className="detail-gallery">
      {video ? (
        <div className="detail-video">
          <iframe
            key={video}
            src={`https://www.youtube-nocookie.com/embed/${video}?autoplay=1&rel=0&playsinline=1`}
            title={`${name} video`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
          <a className="text-link" href={`https://www.youtube.com/watch?v=${video}`} target="_blank" rel="noreferrer">
            Open on YouTube <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      ) : images.length ? (
        <ZoomPhoto src={imgSrc(images[Math.min(active, images.length - 1)])} alt={name} />
      ) : (
        <div className="detail-main-image">
          <div className="product-placeholder">
            <FlaskConical />
            <span>Image available on request</span>
          </div>
        </div>
      )}
      {images.length > 1 && (
        <div className="thumb-row">
          {images.map((im, i) => (
            <button
              className={!video && active === i ? "thumb active" : "thumb"}
              key={im}
              onClick={() => {
                setActive(i);
                setVideo(null);
              }}
            >
              <img src={imgSrc(im)} alt={`${name} image ${i + 1}`} />
            </button>
          ))}
        </div>
      )}
      {ids.length > 0 && (
        <div className="video-row">
          {ids.map((id, i) => {
            const playing = video === id;
            return (
              <button type="button" className="video-toggle" key={id} onClick={() => setVideo(playing ? null : id)}>
                {playing ? <Photo size={16} aria-hidden="true" /> : <Play size={15} fill="currentColor" aria-hidden="true" />}
                {playing ? "Back to photo" : ids.length > 1 ? `Watch video ${i + 1}` : "Watch product video"}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
