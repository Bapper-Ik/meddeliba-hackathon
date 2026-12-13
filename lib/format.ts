/** Naira formatting used everywhere prices appear. */
export function naira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString("en-NG")}`;
}

/** "3 minutes ago" style text for the request and order timelines. */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - new Date(iso).getTime();
  const secs = Math.max(0, Math.round(diffMs / 1000));

  if (secs < 45) return "just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** Countdown text for a sourcing request: "11:42 left" or "expired". */
export function timeLeft(expiresAt: string, now: Date = new Date()): string {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (ms <= 0) return "expired";
  const totalSecs = Math.floor(ms / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${String(secs).padStart(2, "0")} left`;
}

/** Human label for every order state, used in the timeline. */
export function orderStatusLabel(status: string): string {
  switch (status) {
    case "awaiting_payment":
      return "Awaiting payment";
    case "paid":
      return "Payment received";
    case "packing":
      return "Pharmacy is packing";
    case "ready_for_pickup":
      return "Ready for a rider";
    case "assigned":
      return "Rider assigned";
    case "picked_up":
      return "Picked up";
    case "delivering":
      return "On the way";
    case "delivered":
      return "Delivered";
    case "cancelled":
      return "Cancelled";
    default:
      return status;
  }
}

/** The ordered steps shown as a progress rail on the order page. */
export const ORDER_STEPS = [
  "paid",
  "packing",
  "ready_for_pickup",
  "picked_up",
  "delivering",
  "delivered",
] as const;
