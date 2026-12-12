/**
 * Home page "Bioscience live" video (pages/Home/sections/LiveVideo.tsx):
 * any public bioscience video or live stream from YouTube.
 *
 * To change the video, edit YOUTUBE_VIDEO only. It accepts the video ID
 * or any YouTube link to it, live or recorded, for example:
 *   "dQw4w9WgXcQ"
 *   "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
 *   "https://youtu.be/dQw4w9WgXcQ"
 *   "https://www.youtube.com/live/dQw4w9WgXcQ"
 * Leave it empty ("") to show a "video coming soon" card instead.
 */
export const YOUTUBE_VIDEO = "";

/** Optional: true shows the red LIVE badge while the stream is on air. */
export const YOUTUBE_IS_LIVE = false;

/** Where "Watch on YouTube" goes when no video is set (YouTube search for live bioscience videos). */
export const YOUTUBE_CHANNEL_URL =
  "https://www.youtube.com/results?search_query=bioscience+live&sp=EgJAAQ%253D%253D";

/** The 11-character video ID from YOUTUBE_VIDEO, or "" if there is none. */
export function youtubeVideoId(value: string = YOUTUBE_VIDEO): string {
  const v = value.trim();
  if (/^[\w-]{11}$/.test(v)) return v;
  const m = v.match(
    /(?:youtu\.be\/|[?&]v=|\/(?:embed|live|shorts|v)\/)([\w-]{11})(?![\w-])/
  );
  return m ? m[1] : "";
}
