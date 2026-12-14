import { describe, expect, it } from "vitest";
import { canCancel, checkTransition } from "@/lib/domain/orders";
import type { Delivery, Order } from "@/lib/types";
import type { SessionActor } from "@/lib/auth/token";

function actor(role: SessionActor["role"], overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    sub: role === "patient" ? "patient-demo" : `${role}-demo`,
    role,
    name: `${role} demo`,
    iat: 0,
    exp: 9_999_999_999,
    ...overrides,
  };
}

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: "ord_abcd1234",
    requestId: "req_abcd1234",
    prescriptionId: "rx_abcd1234",
    patientId: "patient-demo",
    merchantId: "mrc_1",
    status: "awaiting_payment",
    itemsTotalNgn: 12_000,
    deliveryFeeNgn: 800,
    totalNgn: 12_800,
    paidAt: null,
    deliveredAt: null,
    paymentRef: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function delivery(overrides: Partial<Delivery> = {}): Delivery {
  return {
    id: "dlv_abcd1234",
    orderId: "ord_abcd1234",
    courierId: "cur_1",
    claimedAt: "2026-01-01T00:10:00.000Z",
    pickedUpAt: null,
    deliveredAt: null,
    ...overrides,
  };
}

describe("order transitions", () => {
  it("lets the owning patient pay an unpaid order", () => {
    const result = checkTransition({
      order: order(),
      delivery: null,
      actor: actor("patient"),
    });
    expect(result).toEqual({
      ok: true,
      next: "paid",
      message: expect.stringContaining("Payment received"),
    });
  });

  it("refuses a patient paying another patient's order", () => {
    const result = checkTransition({
      order: order({ patientId: "patient-other" }),
      delivery: null,
      actor: actor("patient"),
    });
    expect(result).toEqual({ ok: false, reason: "not_your_order" });
  });

  it("lets the owning pharmacy start packing a paid order", () => {
    const result = checkTransition({
      order: order({ status: "paid" }),
      delivery: null,
      actor: actor("pharmacy", { merchantId: "mrc_1" }),
    });
    expect(result).toMatchObject({ ok: true, next: "packing" });
  });

  it("refuses a different pharmacy packing the order", () => {
    const result = checkTransition({
      order: order({ status: "paid" }),
      delivery: null,
      actor: actor("pharmacy", { merchantId: "mrc_2" }),
    });
    expect(result).toEqual({ ok: false, reason: "not_your_order" });
  });

  it("refuses a patient advancing the pharmacy's packing step", () => {
    const result = checkTransition({
      order: order({ status: "paid" }),
      delivery: null,
      actor: actor("patient"),
    });
    expect(result).toEqual({ ok: false, reason: "wrong_role" });
  });

  it("requires a claim before a rider can take a packed order", () => {
    const result = checkTransition({
      order: order({ status: "ready_for_pickup" }),
      delivery: delivery({ courierId: null, claimedAt: null }),
      actor: actor("rider", { courierId: "cur_1" }),
    });
    expect(result).toEqual({ ok: false, reason: "claim_required" });
  });

  it("refuses a rider who has not claimed the delivery", () => {
    const result = checkTransition({
      order: order({ status: "assigned" }),
      delivery: delivery({ courierId: null, claimedAt: null }),
      actor: actor("rider", { courierId: "cur_1" }),
    });
    expect(result).toEqual({ ok: false, reason: "unclaimed" });
  });

  it("lets the assigned rider mark a package picked up", () => {
    const result = checkTransition({
      order: order({ status: "assigned" }),
      delivery: delivery(),
      actor: actor("rider", { courierId: "cur_1" }),
    });
    expect(result).toMatchObject({ ok: true, next: "picked_up" });
  });

  it("refuses another rider advancing the delivery", () => {
    const result = checkTransition({
      order: order({ status: "assigned" }),
      delivery: delivery(),
      actor: actor("rider", { courierId: "cur_2" }),
    });
    expect(result).toEqual({ ok: false, reason: "not_your_order" });
  });

  it("treats delivered and cancelled orders as terminal", () => {
    for (const status of ["delivered", "cancelled"] as const) {
      expect(
        checkTransition({ order: order({ status }), delivery: null, actor: actor("admin") }),
      ).toEqual({ ok: false, reason: "terminal" });
    }
  });

  it("allows an operator to move a stalled order", () => {
    const result = checkTransition({
      order: order({ status: "packing" }),
      delivery: null,
      actor: actor("admin"),
    });
    expect(result).toMatchObject({ ok: true, next: "ready_for_pickup" });
  });
});

describe("cancellation policy", () => {
  it("allows the patient to cancel before packing starts", () => {
    expect(canCancel(order({ status: "awaiting_payment" }), actor("patient"))).toBe(true);
    expect(canCancel(order({ status: "paid" }), actor("patient"))).toBe(true);
  });

  it("does not allow cancellation once the pharmacy is packing", () => {
    expect(canCancel(order({ status: "packing" }), actor("patient"))).toBe(false);
    expect(canCancel(order({ status: "delivering" }), actor("patient"))).toBe(false);
  });

  it("does not allow another patient to cancel", () => {
    expect(canCancel(order(), actor("patient", { sub: "patient-other" }))).toBe(false);
  });
});
