import { useEffect, useMemo, useState } from "react";
import { nearestStop, priceStops, rupees } from "@/lib/priceScale";
import "./PriceRange.css";

/** No limit on a side is null. */
export type PriceLimits = { min: number | null; max: number | null };

/**
 * Price filter: a slider with two handles, and two boxes to type an amount.
 * `lowest` and `highest` are the cheapest and dearest product.
 */
export function PriceRange({
  lowest,
  highest,
  value,
  count,
  onChange,
}: {
  lowest: number;
  highest: number;
  value: PriceLimits;
  /** Products shown at the moment, said next to the heading. */
  count: number;
  onChange: (value: PriceLimits) => void;
}) {
  const stops = useMemo(() => priceStops(lowest, highest), [lowest, highest]);
  const end = stops.length - 1;
  const from = value.min === null ? 0 : nearestStop(stops, value.min);
  const to = value.max === null ? end : nearestStop(stops, value.max);

  /** A limit at the very end of the slider is no limit. */
  const set = (min: number, max: number) =>
    onChange({ min: min <= lowest ? null : min, max: max >= highest ? null : max });
  const min = value.min ?? lowest;
  const max = value.max ?? highest;

  // An amount typed beyond the other limit lifts that limit.
  return (
    <div className="filter-group is-price" role="group" aria-label="Price">
      <div className="filter-head">
        Price
        <em role="status">
          {count} {count === 1 ? "product" : "products"}
        </em>
      </div>
      <div className="pr-row">
        <Amount label="Lowest price" value={min} onSet={n => set(Math.min(n, highest), n > max ? highest : max)} />
        <div className="pr-slider">
          <div className="pr-line" aria-hidden="true">
            <i style={{ left: `${(from / end) * 100}%`, right: `${100 - (to / end) * 100}%` }} />
          </div>
          <input
            type="range"
            min={0}
            max={end}
            value={from}
            // Both handles at the right end: the left one has to be on top.
            style={{ zIndex: from > end / 2 ? 2 : 1 }}
            aria-label="Lowest price"
            aria-valuetext={rupees(min)}
            onChange={e => set(stops[Math.min(Number(e.target.value), to)], max)}
          />
          <input
            type="range"
            min={0}
            max={end}
            value={to}
            style={{ zIndex: from > end / 2 ? 1 : 2 }}
            aria-label="Highest price"
            aria-valuetext={rupees(max)}
            onChange={e => set(min, stops[Math.max(Number(e.target.value), from)])}
          />
        </div>
        <Amount label="Highest price" value={max} onSet={n => set(n < min ? lowest : min, Math.max(n, lowest))} />
      </div>
    </div>
  );
}

/** An amount typed by hand; it counts on Enter or when leaving the box. */
function Amount({ label, value, onSet }: { label: string; value: number; onSet: (n: number) => void }) {
  const shown = value.toLocaleString("en-IN");
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const n = Number(text.replace(/[^\d.]/g, ""));
    if (n > 0 && n !== value) onSet(n);
    // Shows the amount again if it was empty or beyond the last product.
    setText(shown);
  };
  return (
    <label className="pr-amount">
      <span aria-hidden="true">₹</span>
      <input
        type="text"
        inputMode="numeric"
        aria-label={label}
        value={text}
        onChange={e => setText(e.target.value)}
        onFocus={e => e.target.select()}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
        }}
      />
    </label>
  );
}
