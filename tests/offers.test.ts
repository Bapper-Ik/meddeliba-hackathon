import { describe, expect, it } from "vitest";
import { bestOffer, rankOffers, summariseOffer } from "@/lib/offers";
import type { Merchant, Offer, PrescriptionItem } from "@/lib/types";

function merchant(id: string, area: string): Merchant {
  return {
    id,
    slug: id,
    name: `Pharmacy ${id}`,
    area,
    city: "Lagos",
    address: "1 Test Road",
    phone: "+2348000000000",
    opens: "08:00",
    closes: "20:00",
    online: true,
    verified: true,
  };
}

function item(id: string, quantity: number | null): PrescriptionItem {
  return {
    id,
    prescriptionId: "rx_abcd1234",
    lineNo: 1,
    rawText: "test",
    name: "Amoxicillin",
    strength: "500 mg",
    form: "capsule",
    quantity,
    dosage: "1 three times daily",
    confidence: 0.95,
    drugId: "drug_1",
    confirmed: true,
  };
}

function offer(id: string, lines: Offer["lines"]): Offer {
  return {
    id,
    requestId: "req_abcd1234",
    merchantId: "mrc_1",
    lines,
    note: null,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

const items = [item("itm_1", 2), item("itm_2", 1)];

describe("offer summaries", () => {
  it("multiplies the unit price by quantity instead of summing prices", () => {
    const summary = summariseOffer(
      offer("off_1", [
        { prescriptionItemId: "itm_1", available: true, quantity: 2, unitPriceNgn: 5_000 },
        { prescriptionItemId: "itm_2", available: true, quantity: 1, unitPriceNgn: 3_000 },
      ]),
      merchant("mrc_1", "Yaba"),
      items,
    );

    expect(summary.itemsTotalNgn).toBe(13_000);
    expect(summary.coveredLines).toBe(2);
    expect(summary.missingItemIds).toEqual([]);
  });

  it("counts an unavailable line as missing and excludes its price", () => {
    const summary = summariseOffer(
      offer("off_1", [
        { prescriptionItemId: "itm_1", available: true, quantity: 2, unitPriceNgn: 5_000 },
        { prescriptionItemId: "itm_2", available: false, quantity: 1, unitPriceNgn: null },
      ]),
      merchant("mrc_1", "Yaba"),
      items,
    );

    expect(summary.coveredLines).toBe(1);
    expect(summary.coverage).toBe(0.5);
    expect(summary.itemsTotalNgn).toBe(10_000);
    expect(summary.missingItemIds).toEqual(["itm_2"]);
  });

  it("falls back to the prescribed quantity when the shop quotes none", () => {
    const summary = summariseOffer(
      offer("off_1", [
        { prescriptionItemId: "itm_1", available: true, quantity: 0, unitPriceNgn: 5_000 },
      ]),
      merchant("mrc_1", "Yaba"),
      items,
    );
    expect(summary.itemsTotalNgn).toBe(10_000);
  });
});

describe("offer ranking", () => {
  const fullCheap = summariseOffer(
    offer("off_cheap", [
      { prescriptionItemId: "itm_1", available: true, quantity: 2, unitPriceNgn: 4_000 },
      { prescriptionItemId: "itm_2", available: true, quantity: 1, unitPriceNgn: 2_000 },
    ]),
    merchant("mrc_1", "Yaba"),
    items,
  );

  const fullExpensive = summariseOffer(
    offer("off_expensive", [
      { prescriptionItemId: "itm_1", available: true, quantity: 2, unitPriceNgn: 9_000 },
      { prescriptionItemId: "itm_2", available: true, quantity: 1, unitPriceNgn: 2_000 },
    ]),
    merchant("mrc_2", "Lekki"),
    items,
  );

  const partial = summariseOffer(
    offer("off_partial", [
      { prescriptionItemId: "itm_1", available: true, quantity: 2, unitPriceNgn: 1_000 },
      { prescriptionItemId: "itm_2", available: false, quantity: 1, unitPriceNgn: null },
    ]),
    merchant("mrc_3", "Ikeja"),
    items,
  );

  it("ranks coverage above a cheaper partial basket", () => {
    const ranked = rankOffers([partial, fullExpensive, fullCheap]);
    expect(ranked.map((entry) => entry.offer.id)).toEqual([
      "off_cheap",
      "off_expensive",
      "off_partial",
    ]);
  });

  it("picks the cheapest full-coverage basket as the best offer", () => {
    expect(bestOffer([partial, fullExpensive, fullCheap])?.offer.id).toBe("off_cheap");
  });

  it("returns null when nobody covers a line", () => {
    const nothing = summariseOffer(
      offer("off_none", [
        { prescriptionItemId: "itm_1", available: false, quantity: 1, unitPriceNgn: null },
        { prescriptionItemId: "itm_2", available: false, quantity: 1, unitPriceNgn: null },
      ]),
      merchant("mrc_4", "Ajah"),
      items,
    );
    expect(bestOffer([nothing])).toBeNull();
  });
});
