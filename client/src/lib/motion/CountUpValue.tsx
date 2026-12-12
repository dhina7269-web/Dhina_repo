import { useRef, type CSSProperties } from "react";
import { MOTION } from "./tokens";
import { useCountUp } from "./useCountUp";

/**
 * Accessible animated number that reserves its final width with a phantom
 * sizer (preventing layout shift) and exposes the final text via `aria-label`.
 * Uses `<data>` + `<var>` instead of `<span>` so legacy descendant selectors like
 * `.fact span` or `.rating-big span` never restyle the animated digits.
 */
export function CountUpValue({
  target,
  duration = MOTION.countDuration,
  decimals = 0,
  prefix = "",
  suffix = "",
  ariaLabel,
  onComplete,
}: {
  target: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  ariaLabel?: string;
  onComplete?: () => void;
}) {
  const hostRef = useRef<HTMLDataElement>(null);
  const liveRef = useRef<HTMLElement>(null);
  const { formatted } = useCountUp(hostRef, {
    target,
    duration,
    decimals,
    onComplete,
    liveRef,
    format: n => `${prefix}${n}${suffix}`,
  });

  const finalFormatted =
    decimals > 0 ? target.toFixed(decimals) : String(Math.round(target));
  const finalText = `${prefix}${finalFormatted}${suffix}`;
  const liveText = `${prefix}${formatted}${suffix}`;

  return (
    <data
      ref={hostRef}
      value={finalFormatted}
      className="m-count-wrap"
      aria-label={ariaLabel || finalText}
    >
      <var className="m-count-sizer" aria-hidden="true">
        {finalText}
      </var>
      <var ref={liveRef} className="m-count-live" aria-hidden="true" style={{ inset: 0 } as CSSProperties}>
        {liveText}
      </var>
    </data>
  );
}
