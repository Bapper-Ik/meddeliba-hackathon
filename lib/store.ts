import seedNetwork from "@/data/seed-network.json";
import { DELIVERY_FEE_NGN, summariseOffer } from "./offers";
import type {
  Courier,
  Delivery,
  DrugForm,
  ExtractedLine,
  Id,
  Merchant,
  Offer,
  OfferLine,
  OfferSummary,
  Order,
  OrderEvent,
  OrderItem,
  OrderStatus,
  Prescription,
  PrescriptionItem,
  RequestRecipient,
  SourcingRequest,
} from "./types";
import { matchDrug } from "./catalogue";

/**
 * In-memory implementation of the medDeliba data layer.
 *
 * The demo runs entirely off this, which keeps the whole flow — upload, fan-out,
 * offers, checkout, packing, delivery — observable without a database. Every
 * function here is the signature the Postgres implementation should satisfy:
 * swap the bodies, keep the calls, and the pages do not change.
 *
 * State lives on `globalThis` so the Next.js dev server's hot reload does not
 * wipe a demo halfway through.
 */

/* -------------------------------------------------------------------------- */
/* Seed                                                                        */
/* -------------------------------------------------------------------------- */

interface SeedMerchant {
  slug: string;
  name: string;
  area: string;
  city: string;
  address: string;
  phone: string;
  opens: string;
  closes: string;
  online: boolean;
  verified: boolean;
}

interface SeedCourier {
  slug: string;
  name: string;
  vehicle: "motorbike" | "bicycle" | "car";
  online: boolean;
}

interface Db {
  merchants: Merchant[];
  couriers: Courier[];
  prescriptions: Prescription[];
  items: PrescriptionItem[];
  requests: SourcingRequest[];
  recipients: RequestRecipient[];
  offers: Offer[];
  orders: Order[];
  orderItems: OrderItem[];
  events: OrderEvent[];
  deliveries: Delivery[];
}

const SEED = seedNetwork as {
  merchants: SeedMerchant[];
  couriers: SeedCourier[];
};

/** Single demo patient until Amplify auth lands. */
export const DEMO_PATIENT_ID = "patient-demo";

/** How long a store has to answer before the request stops collecting offers. */
export const REQUEST_TTL_MINUTES = 15;

function seedDb(): Db {
  return {
    merchants: SEED.merchants.map((m, i) => ({
      id: `mrc_${i + 1}`,
      slug: m.slug,
      name: m.name,
      area: m.area,
      city: m.city,
      address: m.address,
      phone: m.phone,
      opens: m.opens,
      closes: m.closes,
      online: m.online,
      verified: m.verified,
    })),
    couriers: SEED.couriers.map((c, i) => ({
      id: `cur_${i + 1}`,
      slug: c.slug,
      name: c.name,
      vehicle: c.vehicle,
      online: c.online,
    })),
    prescriptions: [],
    items: [],
    requests: [],
    recipients: [],
    offers: [],
    orders: [],
    orderItems: [],
    events: [],
    deliveries: [],
  };
}

const globalForDb = globalThis as unknown as { __meddelibaDb?: Db };

function db(): Db {
  if (!globalForDb.__meddelibaDb) globalForDb.__meddelibaDb = seedDb();
  return globalForDb.__meddelibaDb;
}

/** Wipes all demo activity but keeps the seeded network. Used by the reset control. */
export function resetDemoData(): void {
  globalForDb.__meddelibaDb = seedDb();
}

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

/* -------------------------------------------------------------------------- */
/* Merchants and couriers                                                      */
/* -------------------------------------------------------------------------- */

export function listMerchants(): Merchant[] {
  return [...db().merchants];
}

export function merchantById(id: Id): Merchant | null {
  return db().merchants.find((m) => m.id === id) ?? null;
}

export function merchantBySlug(slug: string): Merchant | null {
  return db().merchants.find((m) => m.slug === slug) ?? null;
}

export function setMerchantOnline(merchantId: Id, online: boolean): void {
  const m = db().merchants.find((x) => x.id === merchantId);
  if (m) m.online = online;
}

export function listCouriers(): Courier[] {
  return [...db().couriers];
}

/* -------------------------------------------------------------------------- */
/* Prescriptions                                                               */
/* -------------------------------------------------------------------------- */

export interface ExtractionInput {
  prescriberName: string | null;
  prescriberClinic: string | null;
  prescribedOn: string | null;
  unreadable: string[];
  notes: string | null;
  items: ExtractedLine[];
}

/**
 * Stores the scan and its extracted lines. Each line is matched against the
 * catalogue here, once, so every later screen compares the same drug ids.
 */
export function createPrescription(params: {
  patientId?: Id;
  imageUrl: string;
  extraction: ExtractionInput;
  extractionMode?: "bedrock" | "fixture";
}): Prescription {
  const store = db();
  const prescription: Prescription = {
    id: newId("rx"),
    patientId: params.patientId ?? DEMO_PATIENT_ID,
    imageUrl: params.imageUrl,
    status: "extracted",
    extractionMode: params.extractionMode ?? "bedrock",
    prescriberName: params.extraction.prescriberName,
    prescriberClinic: params.extraction.prescriberClinic,
    prescribedOn: params.extraction.prescribedOn,
    unreadable: params.extraction.unreadable,
    notes: params.extraction.notes,
    createdAt: nowIso(),
  };
  store.prescriptions.push(prescription);

  params.extraction.items.forEach((line, index) => {
    const match = matchDrug({
      name: line.name,
      strength: line.strength,
      form: line.form,
    });
    const item: PrescriptionItem = {
      id: newId("itm"),
      prescriptionId: prescription.id,
      lineNo: index + 1,
      rawText: line.rawText,
      name: line.name,
      strength: line.strength,
      form: (line.form as DrugForm | null) ?? null,
      quantity: line.quantity,
      dosage: line.dosage,
      confidence: line.confidence,
      drugId: match.drug?.id ?? null,
      // Auto-confirm only confident, matched lines; the rest need the patient.
      confirmed: line.confidence >= 0.6 && match.drug !== null,
    };
    store.items.push(item);
  });

  return prescription;
}

export function getPrescription(id: Id): Prescription | null {
  return db().prescriptions.find((p) => p.id === id) ?? null;
}

export function listPrescriptionItems(prescriptionId: Id): PrescriptionItem[] {
  return db()
    .items.filter((i) => i.prescriptionId === prescriptionId)
    .sort((a, b) => a.lineNo - b.lineNo);
}

/** Applies the patient's correction to a line and marks it confirmed. */
export function confirmItem(
  itemId: Id,
  patch: { name?: string; strength?: string | null; quantity?: number | null; drugId?: string | null },
): PrescriptionItem | null {
  const item = db().items.find((i) => i.id === itemId);
  if (!item) return null;

  if (patch.name !== undefined) item.name = patch.name;
  if (patch.strength !== undefined) item.strength = patch.strength;
  if (patch.quantity !== undefined) item.quantity = patch.quantity;

  if (patch.drugId !== undefined) {
    item.drugId = patch.drugId;
  } else if (patch.name !== undefined || patch.strength !== undefined) {
    const match = matchDrug({ name: item.name, strength: item.strength, form: item.form });
    item.drugId = match.drug?.id ?? null;
  }

  item.confirmed = true;
  return item;
}

export function pendingItemCount(prescriptionId: Id): number {
  return listPrescriptionItems(prescriptionId).filter((i) => !i.confirmed).length;
}

/* -------------------------------------------------------------------------- */
/* Sourcing requests                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Fans the prescription out to every online store the platform knows about.
 *
 * Order of notification is proximity-first in production. The demo network is
 * small enough that every online store is reached, which is what the seeded
 * data is sized for.
 */
export function createSourcingRequest(params: {
  prescriptionId: Id;
  radiusKm?: number;
}): SourcingRequest {
  const store = db();
  const prescription = getPrescription(params.prescriptionId);
  if (!prescription) throw new Error("Prescription not found");

  const created = new Date();
  const request: SourcingRequest = {
    id: newId("req"),
    prescriptionId: prescription.id,
    patientId: prescription.patientId,
    status: "collecting",
    radiusKm: params.radiusKm ?? 10,
    createdAt: created.toISOString(),
    expiresAt: new Date(created.getTime() + REQUEST_TTL_MINUTES * 60_000).toISOString(),
  };
  store.requests.push(request);
  prescription.status = "broadcast";

  for (const merchant of store.merchants) {
    if (!merchant.online) continue;
    store.recipients.push({
      id: newId("rcp"),
      requestId: request.id,
      merchantId: merchant.id,
      state: "notified",
      notifiedAt: nowIso(),
      respondedAt: null,
    });
  }

  return request;
}

export function getRequest(id: Id): SourcingRequest | null {
  const request = db().requests.find((r) => r.id === id) ?? null;
  if (!request) return null;
  if (
    request.status === "collecting" &&
    new Date(request.expiresAt).getTime() < Date.now()
  ) {
    request.status = "expired";
  }
  return request;
}

export function listRecipients(requestId: Id): RequestRecipient[] {
  return db().recipients.filter((r) => r.requestId === requestId);
}

export function recipientFor(requestId: Id, merchantId: Id): RequestRecipient | null {
  return (
    db().recipients.find(
      (r) => r.requestId === requestId && r.merchantId === merchantId,
    ) ?? null
  );
}

export function markRecipientViewed(requestId: Id, merchantId: Id): void {
  const recipient = recipientFor(requestId, merchantId);
  if (recipient && recipient.state === "notified") recipient.state = "viewed";
}

/** The merchant inbox: every request routed to this store, newest first. */
export interface InboxEntry {
  request: SourcingRequest;
  prescription: Prescription;
  items: PrescriptionItem[];
  recipient: RequestRecipient;
  hasOffer: boolean;
}

export function inboxForMerchant(merchantId: Id): InboxEntry[] {
  const store = db();
  const entries: InboxEntry[] = [];

  for (const recipient of store.recipients) {
    if (recipient.merchantId !== merchantId) continue;
    const request = getRequest(recipient.requestId);
    if (!request) continue;
    const prescription = getPrescription(request.prescriptionId);
    if (!prescription) continue;
    entries.push({
      request,
      prescription,
      items: listPrescriptionItems(prescription.id),
      recipient,
      hasOffer: store.offers.some(
        (o) => o.requestId === request.id && o.merchantId === merchantId,
      ),
    });
  }

  return entries.sort(
    (a, b) =>
      new Date(b.request.createdAt).getTime() - new Date(a.request.createdAt).getTime(),
  );
}

/* -------------------------------------------------------------------------- */
/* Offers                                                                      */
/* -------------------------------------------------------------------------- */

export function submitOffer(params: {
  requestId: Id;
  merchantId: Id;
  lines: OfferLine[];
  note?: string | null;
}): Offer {
  const store = db();
  const existing = store.offers.find(
    (o) => o.requestId === params.requestId && o.merchantId === params.merchantId,
  );

  const offer: Offer = existing ?? {
    id: newId("off"),
    requestId: params.requestId,
    merchantId: params.merchantId,
    lines: [],
    note: null,
    createdAt: nowIso(),
  };

  offer.lines = params.lines;
  offer.note = params.note ?? null;
  offer.createdAt = nowIso();
  if (!existing) store.offers.push(offer);

  const recipient = recipientFor(params.requestId, params.merchantId);
  if (recipient) {
    recipient.state = "responded";
    recipient.respondedAt = nowIso();
  }

  return offer;
}

export function listOfferSummaries(requestId: Id): OfferSummary[] {
  const store = db();
  const request = getRequest(requestId);
  if (!request) return [];
  const items = listPrescriptionItems(request.prescriptionId);

  const summaries: OfferSummary[] = [];
  for (const offer of store.offers) {
    if (offer.requestId !== requestId) continue;
    const merchant = merchantById(offer.merchantId);
    if (!merchant) continue;
    summaries.push(summariseOffer(offer, merchant, items));
  }
  return summaries;
}

/* -------------------------------------------------------------------------- */
/* Orders                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Builds the basket from the lines the chosen store said it has. Payment comes
 * next; nothing is reserved until the order is paid.
 */
export function createOrder(params: {
  offerId: Id;
  patientId?: Id;
}): Order {
  const store = db();
  const offer = store.offers.find((o) => o.id === params.offerId);
  if (!offer) throw new Error("Offer not found");

  const request = getRequest(offer.requestId);
  if (!request) throw new Error("Request not found");

  const items = listPrescriptionItems(request.prescriptionId);
  const available = offer.lines.filter((l) => l.available && (l.unitPriceNgn ?? 0) > 0);

  const order: Order = {
    id: newId("ord"),
    requestId: request.id,
    prescriptionId: request.prescriptionId,
    patientId: params.patientId ?? request.patientId,
    merchantId: offer.merchantId,
    status: "awaiting_payment",
    itemsTotalNgn: 0,
    deliveryFeeNgn: DELIVERY_FEE_NGN,
    totalNgn: 0,
    paidAt: null,
    deliveredAt: null,
    createdAt: nowIso(),
  };
  store.orders.push(order);

  let total = 0;
  for (const line of available) {
    const item = items.find((i) => i.id === line.prescriptionItemId);
    if (!item) continue;
    const unitPrice = line.unitPriceNgn ?? 0;
    const quantity = line.quantity || item.quantity || 1;
    total += unitPrice * quantity;
    store.orderItems.push({
      id: newId("oit"),
      orderId: order.id,
      prescriptionItemId: item.id,
      name: item.name,
      strength: item.strength,
      quantity,
      unitPriceNgn: unitPrice,
    });
  }

  order.itemsTotalNgn = total;
  order.totalNgn = total + DELIVERY_FEE_NGN;

  recordEvent(order, "system", "awaiting_payment", "Order created, waiting for payment.");

  const prescription = getPrescription(request.prescriptionId);
  if (prescription) prescription.status = "ordered";

  return order;
}

export function getOrder(id: Id): Order | null {
  return db().orders.find((o) => o.id === id) ?? null;
}

export function listOrderItems(orderId: Id): OrderItem[] {
  return db().orderItems.filter((i) => i.orderId === orderId);
}

export function listOrderEvents(orderId: Id): OrderEvent[] {
  return db()
    .events.filter((e) => e.orderId === orderId)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export function listOrdersForPatient(patientId: Id = DEMO_PATIENT_ID): Order[] {
  return db()
    .orders.filter((o) => o.patientId === patientId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function listOrdersForMerchant(merchantId: Id): Order[] {
  return db()
    .orders.filter((o) => o.merchantId === merchantId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function recordEvent(
  order: Order,
  actor: OrderEvent["actor"],
  status: OrderStatus,
  message: string,
): OrderEvent {
  const event: OrderEvent = {
    id: newId("evt"),
    orderId: order.id,
    actor,
    status,
    message,
    createdAt: nowIso(),
  };
  db().events.push(event);
  return event;
}

/**
 * The only way an order moves. Each transition is explicit so an invalid jump
 * (paid straight to delivered, say) is impossible to express.
 */
const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  awaiting_payment: "paid",
  paid: "packing",
  packing: "ready_for_pickup",
  ready_for_pickup: "assigned",
  assigned: "picked_up",
  picked_up: "delivering",
  delivering: "delivered",
};

const TRANSITION_MESSAGE: Partial<Record<OrderStatus, string>> = {
  paid: "Payment received. The pharmacy has been notified to pack your order.",
  packing: "The pharmacy is packing your medicines.",
  ready_for_pickup: "Packed and waiting for a rider.",
  assigned: "A rider has been assigned.",
  picked_up: "The rider has collected your package.",
  delivering: "Your order is on the way.",
  delivered: "Delivered. Please follow the dosage instructions on your prescription.",
};

export function advanceOrder(orderId: Id, actor: OrderEvent["actor"]): Order | null {
  const order = getOrder(orderId);
  if (!order) return null;

  const next = NEXT_STATUS[order.status];
  if (!next) return order;

  order.status = next;
  const stamp = nowIso();

  if (next === "paid") order.paidAt = stamp;
  if (next === "delivered") order.deliveredAt = stamp;

  if (next === "ready_for_pickup") {
    const delivery = ensureDelivery(order.id);
    delivery.claimedAt = null;
  }
  if (next === "picked_up") {
    const delivery = ensureDelivery(order.id);
    delivery.pickedUpAt = stamp;
  }
  if (next === "delivered") {
    const delivery = ensureDelivery(order.id);
    delivery.deliveredAt = stamp;
  }

  recordEvent(order, actor, next, TRANSITION_MESSAGE[next] ?? next.replace(/_/g, " "));
  return order;
}

export function cancelOrder(orderId: Id, actor: OrderEvent["actor"] = "patient"): Order | null {
  const order = getOrder(orderId);
  if (!order) return null;
  if (order.status === "delivered" || order.status === "cancelled") return order;
  order.status = "cancelled";
  recordEvent(order, actor, "cancelled", "Order cancelled.");
  return order;
}

/* -------------------------------------------------------------------------- */
/* Deliveries                                                                  */
/* -------------------------------------------------------------------------- */

function ensureDelivery(orderId: Id): Delivery {
  const store = db();
  let delivery = store.deliveries.find((d) => d.orderId === orderId);
  if (!delivery) {
    delivery = {
      id: newId("dlv"),
      orderId,
      courierId: null,
      claimedAt: null,
      pickedUpAt: null,
      deliveredAt: null,
    };
    store.deliveries.push(delivery);
  }
  return delivery;
}

export function getDelivery(orderId: Id): Delivery | null {
  return db().deliveries.find((d) => d.orderId === orderId) ?? null;
}

/** Packages a rider can claim: paid, packed, and not yet assigned. */
export interface AvailablePackage {
  order: Order;
  merchant: Merchant;
  itemCount: number;
}

export function listAvailablePackages(): AvailablePackage[] {
  const store = db();
  const results: AvailablePackage[] = [];
  for (const order of store.orders) {
    if (order.status !== "ready_for_pickup") continue;
    const merchant = merchantById(order.merchantId);
    if (!merchant) continue;
    results.push({
      order,
      merchant,
      itemCount: listOrderItems(order.id).length,
    });
  }
  return results.sort(
    (a, b) => new Date(a.order.createdAt).getTime() - new Date(b.order.createdAt).getTime(),
  );
}

export function claimDelivery(orderId: Id, courierId: Id): Order | null {
  const order = getOrder(orderId);
  if (!order || order.status !== "ready_for_pickup") return order ?? null;

  const delivery = ensureDelivery(orderId);
  delivery.courierId = courierId;
  delivery.claimedAt = nowIso();

  order.status = "assigned";
  recordEvent(order, "courier", "assigned", "A rider has claimed your package.");
  return order;
}

export function deliveriesForCourier(courierId: Id): Order[] {
  const store = db();
  const orderIds = new Set(
    store.deliveries.filter((d) => d.courierId === courierId).map((d) => d.orderId),
  );
  return store.orders
    .filter((o) => orderIds.has(o.id))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/* -------------------------------------------------------------------------- */
/* Demo helpers                                                                */
/* -------------------------------------------------------------------------- */

/** Snapshot for the merchant dashboard header. */
export function merchantStats(merchantId: Id) {
  const orders = listOrdersForMerchant(merchantId);
  return {
    incoming: inboxForMerchant(merchantId).filter((e) => !e.hasOffer && e.request.status === "collecting")
      .length,
    toPack: orders.filter((o) => o.status === "paid" || o.status === "packing").length,
    delivered: orders.filter((o) => o.status === "delivered").length,
  };
}
