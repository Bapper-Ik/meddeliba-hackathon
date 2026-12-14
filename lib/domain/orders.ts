import type { Delivery, Order, OrderStatus } from "@/lib/types";
import type { Role, SessionActor } from "@/lib/auth/token";

/**
 * The order lifecycle, as one explicit table.
 *
 * Previously any caller could move an order to its "next" state and the actor
 * was whatever the form posted. Here the next state, the role allowed to cause
 * it, and the ownership check are all data, so the UI and the server action
 * cannot drift apart, and an illegal transition is a typed refusal rather than
 * a silent write.
 */

export interface OrderTransition {
  readonly to: OrderStatus;
  readonly roles: readonly Role[];
  readonly message: string;
  /** Riders take this step by claiming a package, not by advancing it. */
  readonly viaClaim?: boolean;
}

export const ORDER_TRANSITIONS: Partial<Record<OrderStatus, OrderTransition>> = {
  awaiting_payment: {
    to: "paid",
    roles: ["patient"],
    message: "Payment received. The pharmacy has been notified to pack your order.",
  },
  paid: {
    to: "packing",
    roles: ["pharmacy"],
    message: "The pharmacy is packing your medicines.",
  },
  packing: {
    to: "ready_for_pickup",
    roles: ["pharmacy"],
    message: "Packed and waiting for a rider.",
  },
  ready_for_pickup: {
    to: "assigned",
    roles: ["rider"],
    message: "A rider has claimed your package.",
    viaClaim: true,
  },
  assigned: {
    to: "picked_up",
    roles: ["rider"],
    message: "The rider has collected your package.",
  },
  picked_up: {
    to: "delivering",
    roles: ["rider"],
    message: "Your order is on the way.",
  },
  delivering: {
    to: "delivered",
    roles: ["rider"],
    message: "Delivered. Please follow the dosage instructions on your prescription.",
  },
};

export type TransitionRefusal =
  | "terminal"
  | "claim_required"
  | "wrong_role"
  | "not_your_order"
  | "unclaimed";

export type TransitionCheck =
  | { ok: true; next: OrderStatus; message: string }
  | { ok: false; reason: TransitionRefusal };

function owns(order: Order, delivery: Delivery | null, actor: SessionActor): boolean {
  switch (actor.role) {
    case "admin":
      return true;
    case "patient":
      return order.patientId === actor.sub;
    case "pharmacy":
      return Boolean(actor.merchantId) && order.merchantId === actor.merchantId;
    case "rider":
      if (delivery?.courierId) return delivery.courierId === actor.courierId;
      // A package that nobody has claimed is not yet any rider's delivery.
      return false;
  }
}

export function checkTransition(params: {
  order: Order;
  delivery: Delivery | null;
  actor: SessionActor;
}): TransitionCheck {
  const { order, delivery, actor } = params;

  const rule = ORDER_TRANSITIONS[order.status];
  if (!rule) return { ok: false, reason: "terminal" };
  if (rule.viaClaim) return { ok: false, reason: "claim_required" };
  // Operations can unblock a stalled order; every other actor is role-bound.
  if (actor.role !== "admin" && !rule.roles.includes(actor.role)) {
    return { ok: false, reason: "wrong_role" };
  }

  if (actor.role === "rider" && !delivery?.courierId) {
    return { ok: false, reason: "unclaimed" };
  }
  if (!owns(order, delivery, actor)) return { ok: false, reason: "not_your_order" };

  return { ok: true, next: rule.to, message: rule.message };
}

/** A patient can abandon an order until the pharmacy starts packing. */
export function canCancel(order: Order, actor: SessionActor): boolean {
  if (order.status !== "awaiting_payment" && order.status !== "paid") return false;
  if (actor.role === "admin") return true;
  return actor.role === "patient" && order.patientId === actor.sub;
}

export function isTerminal(status: OrderStatus): boolean {
  return status === "delivered" || status === "cancelled";
}

/** Labels for the refusal reasons, safe to show to an operator. */
export const REFUSAL_MESSAGES: Record<TransitionRefusal, string> = {
  terminal: "This order cannot move any further.",
  claim_required: "A rider claims this step from the rider dashboard.",
  wrong_role: "Your role cannot make this change.",
  not_your_order: "This order is not assigned to you.",
  unclaimed: "No rider has claimed this order yet.",
};
