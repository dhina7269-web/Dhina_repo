import { ImagePlus } from "lucide-react";
import { Words } from "@/components/Words";
import { DotField } from "@/lib/dotField";
import { HeadingFx, type HeadingFxKind } from "@/lib/headingFx";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import "./PageIntro.css";

/**
 * Hero banner behind the intro. `file` is where the photo goes, under
 * client/public (e.g. "/images/careers-hero.webp"). Until `ready` is set the
 * banner shows a placeholder frame naming that file; set `ready` once the
 * photo is in place and it is shown behind the heading. With `video` set,
 * that clip plays silently on a loop and `file` is its still poster (shown
 * alone when the visitor prefers reduced motion).
 */
export type PageBanner = {
  file: string;
  ready?: boolean;
  tone?: "light" | "dark";
  position?: string;
  mobilePosition?: string;
  video?: string;
};

export function PageIntro({
  eyebrow,
  title,
  body,
  fx,
  banner,
  children,
}: {
  eyebrow: string;
  title: string;
  body: string;
  fx?: HeadingFxKind;
  banner?: PageBanner;
  /** Extra controls shown after the intro text. */
  children?: React.ReactNode;
}) {
  const reducedMotion = usePrefersReducedMotion();
  return (
    <section
      className={`page-intro wrap${banner ? " has-banner" : ""}${banner?.ready ? " has-filled-banner" : ""}${banner?.ready && banner.video ? " has-video-banner" : ""}`}
      data-tone={banner?.ready ? banner.tone || "light" : undefined}
    >
      {banner ? (
        banner.ready ? (
          <div
            className="page-banner is-filled"
            style={
              {
                "--banner-pos": banner.position || "66% 48%",
                "--banner-pos-mobile": banner.mobilePosition || "72% 56%",
              } as React.CSSProperties
            }
            aria-hidden="true"
          >
            {banner.video && !reducedMotion ? (
              <video
                className="page-banner-img"
                src={banner.video}
                poster={banner.file}
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
              />
            ) : (
              <img
                className="page-banner-img"
                src={banner.file}
                alt=""
                decoding="async"
                fetchPriority="high"
              />
            )}
          </div>
        ) : (
          <div className="page-banner is-placeholder" aria-hidden="true">
            <div className="page-banner-label">
              <ImagePlus size={20} strokeWidth={1.75} />
              <strong>Hero banner image</strong>
              <span>1672 × 941 px (same as the About photo), WebP</span>
              <code>client/public{banner.file}</code>
            </div>
          </div>
        )
      ) : fx ? (
        <HeadingFx kind={fx} />
      ) : (
        <DotField variant="intro" />
      )}
      <div className="eyebrow">
        <span />
        {eyebrow}
      </div>
      <h1 className="intro-words">
        <Words key={title} text={title} />
      </h1>
      {body && <p>{body}</p>}
      {children}
    </section>
  );
}
