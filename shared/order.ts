/** An order is an accepted quotation on its way to the customer. */

export const ORDER_STEPS = ["confirmed", "packed", "dispatched", "delivered"] as const;
export type OrderStep = (typeof ORDER_STEPS)[number];
export type OrderStatus = OrderStep | "cancelled";
export const ORDER_STATUSES = [...ORDER_STEPS, "cancelled"] as const satisfies readonly OrderStatus[];

export const ORDER_LABEL: Record<OrderStatus, string> = {
  confirmed: "Order confirmed",
  packed: "Packed",
  dispatched: "Dispatched",
  delivered: "Delivered",
  cancelled: "Order cancelled",
};

/** "TDS deducted" settles the part a company pays to the tax office instead. */
export const PAYMENT_METHODS = ["Bank transfer", "UPI", "Cheque", "Cash", "TDS deducted", "Other"] as const;

/** "O-2026-0042": the year it was confirmed plus its id. */
export const orderNumber = (id: number, createdAt: Date | string) => `O-${new Date(createdAt).getFullYear()}-${String(id).padStart(4, "0")}`;

/** What is still to be paid. Less than a rupee is rounding, not a debt. */
export function balanceOf(total: number, paid: number): number {
  const left = Math.round((total - paid) * 100) / 100;
  return left < 1 ? 0 : left;
}

/** What the customer sees of their order. Amounts are only on the quotation's own page. */
export type PublicOrder = {
  number: string;
  status: OrderStatus;
  /** When each step was reached. */
  dates: Partial<Record<OrderStatus, string>>;
  expectedOn: string | null;
  courier: string;
  trackingNo: string;
  trackingUrl: string;
};
