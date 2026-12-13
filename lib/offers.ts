import type {
  Merchant,
  Offer,
  OfferSummary,
  PrescriptionItem,
} from "./types";

/**
 * Turns a merchant's raw answer into the numbers the patient compares.
 *
 * Coverage is what matters most: a store that is ₦400 cheaper but misses two of
 * four drugs is not the better choice, it is a second errand.
 */
export function summariseOffer(
  offer: Offer,
  merchant: Merchant,
  items: PrescriptionItem[],
): OfferSummary {
  const byItem = new Map(offer.lines.map((l) => [l.prescriptionItemId, l]));
  let coveredLines = 0;
  let itemsTotalNgn = 0;
  const missingItemIds: string[] = [];

  for (const item of items) {
    const line = byItem.get(item.id);
    if (line?.available) {
      coveredLines += 1;
      // The patient compares basket totals, not unit prices: multiply.
      const quantity = line.quantity || item.quantity || 1;
      itemsTotalNgn += (line.unitPriceNgn ?? 0) * quantity;
    } else {
      missingItemIds.push(item.id);
    }
  }

  return {
    offer,
    merchant,
    coveredLines,
    totalLines: items.length,
    coverage: items.length === 0 ? 0 : coveredLines / items.length,
    itemsTotalNgn,
    missingItemIds,
  };
}

/**
 * Default ordering for the offers table: full coverage first, then the cheaper
 * basket, then the closer store. The patient can re-sort, but the first row
 * should already be the sensible choice.
 */
export function rankOffers(offers: OfferSummary[]): OfferSummary[] {
  return [...offers].sort((a, b) => {
    if (b.coverage !== a.coverage) return b.coverage - a.coverage;
    if (a.itemsTotalNgn !== b.itemsTotalNgn) {
      return a.itemsTotalNgn - b.itemsTotalNgn;
    }
    return a.merchant.area.localeCompare(b.merchant.area);
  });
}

/** The best single store, or null when nobody has answered yet. */
export function bestOffer(offers: OfferSummary[]): OfferSummary | null {
  const ranked = rankOffers(offers).filter((o) => o.coveredLines > 0);
  return ranked[0] ?? null;
}

/** Flat courier fee for the demo; real pricing would vary by distance. */
export const DELIVERY_FEE_NGN = 800;

/**
 * A starting figure for the merchant's price box so a demo does not stall on
 * typing four prices. It is only a suggestion the pharmacist overwrites — the
 * quote that reaches the patient is whatever they submit.
 */
export function suggestedUnitPrice(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % 100000;
  }
  const base = 500 + (hash % 4000);
  return Math.round(base / 50) * 50;
}
