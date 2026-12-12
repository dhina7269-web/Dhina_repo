import { ImagePlus } from "lucide-react";
import { Words } from "@/components/Words";
import { DotField } from "@/lib/dotField";
import { HeadingFx, type HeadingFxKind } from "@/lib/headingFx";
import "./PageIntro.css";

/**
 * Hero banner behind the intro. `file` is where the photo goes, under
 * client/public (e.g. "/images/careers-hero.webp"). Until `ready` is set the
 * banner shows a placeholder frame naming that file; set `ready` once the
 * photo is in place and it is shown behind the heading.
 */
export type PageBanner = { file: string; ready?: boolean };

export function PageIntro({
  eyebrow,
  title,
  body,
  fx,
  banner,
}: {
  eyebrow: string;
  title: string;
  body: string;
  fx?: HeadingFxKind;
  banner?: PageBanner;
}) {
  return (
    <section className={`page-intro wrap${banner ? " has-banner" : ""}`}>
      {banner ? (
        banner.ready ? (
          <div
            className="page-banner is-filled"
            style={{ "--banner-img": `url("${banner.file}")` } as React.CSSProperties}
            aria-hidden="true"
          />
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
    </section>
  );
}
