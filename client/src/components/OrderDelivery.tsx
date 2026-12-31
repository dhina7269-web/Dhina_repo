import type { OrderStatus, PublicOrder } from "@shared/order";
import "./OrderDelivery.css";

/** What a customer reads about their order, on the request page and the quotation's page. */
export const ORDER_TEXT: Record<OrderStatus, string> = {
  confirmed: "Thank you for your order. We are getting it ready.",
  packed: "Your order is packed and will be sent soon.",
  dispatched: "Your order is on its way to you.",
  delivered: "Your order has been delivered. Is something missing or damaged? Please tell us.",
  cancelled: "This order has been cancelled. Contact us if you have questions.",
};

const fmtDay = (d: string) => new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Dates, courier and tracking as label and value; nothing when nothing is known yet. */
export function DeliveryFacts({ order: o, money = [] }: { order: PublicOrder; money?: [string, string][] }) {
  const sent = o.status === "dispatched" || o.status === "delivered";
  const facts = (
    [
      ["Sent on", sent && o.dates.dispatched ? fmtDay(o.dates.dispatched) : ""],
      ["Delivered on", o.dates.delivered && o.status === "delivered" ? fmtDay(o.dates.delivered) : ""],
      ["Expected delivery", o.expectedOn && o.status !== "delivered" && o.status !== "cancelled" ? fmtDay(o.expectedOn) : ""],
      ["Courier", sent ? o.courier : ""],
      ["Tracking number", sent ? o.trackingNo : ""],
      ...money,
    ] as [string, string][]
  ).filter(([, v]) => v);
  if (!facts.length) return null;
  return (
    <div className="od-facts">
      <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {o.status === "dispatched" && o.trackingUrl && <a className="button" href={o.trackingUrl} target="_blank" rel="noopener noreferrer">Track the parcel</a>}
    </div>
  );
}
