import { Words } from "@/components/Words";
import { DotField } from "@/lib/dotField";
import { HeadingFx, type HeadingFxKind } from "@/lib/headingFx";
import "./PageIntro.css";

export function PageIntro({
  eyebrow,
  title,
  body,
  fx,
}: {
  eyebrow: string;
  title: string;
  body: string;
  fx?: HeadingFxKind;
}) {
  return (
    <section className="page-intro wrap">
      {fx ? <HeadingFx kind={fx} /> : <DotField variant="intro" />}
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
