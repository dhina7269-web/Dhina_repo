import { useState } from "react";
import { ArrowUpRight, Play, VideoOff } from "lucide-react";
import { Words } from "@/components/Words";
import {
  YOUTUBE_CHANNEL_URL,
  YOUTUBE_IS_LIVE,
  YOUTUBE_VIDEO,
  youtubeVideoId,
} from "@/config/youtubeLive";
import "./LiveVideo.css";

/**
 * Compact section that plays a general bioscience video (live or recorded)
 * from YouTube on the home page.
 * The video is set in config/youtubeLive.ts. Until a visitor presses play
 * only a thumbnail loads (no YouTube scripts); the official embed then
 * plays inline. A missing or broken video shows a quiet placeholder.
 */
export function LiveVideo() {
  const id = youtubeVideoId(YOUTUBE_VIDEO);
  const [playing, setPlaying] = useState(false);
  const [broken, setBroken] = useState(false);
  const available = Boolean(id) && !broken;
  const live = YOUTUBE_IS_LIVE && available;
  const youtubeUrl = id
    ? `https://www.youtube.com/watch?v=${id}`
    : YOUTUBE_CHANNEL_URL;
  const title = "Bioscience live video on YouTube";

  return (
    <div className="live-video">
      <div className="live-video-copy section-head">
        <div>
          <div className="eyebrow">
            <span />
            {live ? "LIVE NOW" : "BIOSCIENCE LIVE"}
          </div>
          <h2 className="scroll-words">
            <Words text="Watch Bioscience Live Sessions" />
          </h2>
          <p>
            Live lectures, lab demonstrations and talks from the bioscience
            community, streamed on YouTube.
          </p>
          {youtubeUrl && (
            <a
              className="button button-small button-outline"
              href={youtubeUrl}
              target="_blank"
              rel="noreferrer"
            >
              Watch on YouTube <ArrowUpRight size={15} />
            </a>
          )}
        </div>
      </div>

      <div className="live-player">
        {!available ? (
          <div className="live-player-empty" role="note">
            <VideoOff size={22} strokeWidth={1.75} aria-hidden="true" />
            <strong>
              {id ? "This video isn't available" : "Video coming soon"}
            </strong>
            <span>
              {id
                ? "It may be private or removed. Try it on YouTube."
                : "A live bioscience video will appear here."}
            </span>
          </div>
        ) : playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            className="live-player-poster"
            onClick={() => setPlaying(true)}
            aria-label={`Play: ${title}`}
          >
            <img
              src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setBroken(true)}
              // For an ID that doesn't exist (or a removed/private video)
              // YouTube serves a 120 × 90 grey stand-in instead of an error;
              // a real thumbnail at this size is 480 × 360.
              onLoad={e => {
                if (e.currentTarget.naturalWidth <= 120) setBroken(true);
              }}
            />
            <span className="video-play" aria-hidden="true">
              <Play size={18} fill="currentColor" />
            </span>
          </button>
        )}
        {live && !playing && (
          <span className="live-badge" aria-label="Live now">
            <i aria-hidden="true" />
            LIVE
          </span>
        )}
      </div>
    </div>
  );
}
