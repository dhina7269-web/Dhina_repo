/**
 * Stops for the price slider. Most products cost little and a few cost lakhs,
 * so the stops lie close together at the low end: every ₹250 up to 5,000,
 * ₹500 up to 25,000, then ever wider. Each stop takes the same room on the
 * slider. The first and last are the cheapest and dearest product.
 */
const BANDS: [upTo: number, step: number][] = [
  [5_000, 250],
  [25_000, 500],
  [100_000, 5_000],
  [1_000_000, 50_000],
  [Infinity, 500_000],
];

export function priceStops(min: number, max: number): number[] {
  if (!(max > min)) return [min];
  const stops = [min];
  let at = 0;
  for (const [upTo, step] of BANDS) {
    while (at < upTo && at + step < max) {
      at += step;
      if (at > min) stops.push(at);
    }
    if (at + step >= max) break;
  }
  return [...stops, max];
}

/** The stop closest to a price typed by hand. */
export const nearestStop = (stops: number[], value: number) =>
  stops.reduce((best, s, i) => (Math.abs(s - value) < Math.abs(stops[best] - value) ? i : best), 0);

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
