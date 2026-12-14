import seedNetwork from "@/data/seed-network.json";
import { DELIVERY_FEE_NGN, summariseOffer } from "./offers";
import { matchDrug } from "./catalogue";
import {
  deleteByType,
  getItem,
  key,
  putItem,
  putItemIfAbsent,
  queryPk,
  scanType,
} from "./dynamo";
import { ConflictError, ForbiddenError, NotFoundError } from "./errors";
import { canCancel, checkTransition, REFUSAL_MESSAGES } from "./domain/orders";
import type { SessionActor } from "./auth/token";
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

/**
 * Data access for medDeliba, backed by DynamoDB.
 *
 * The demo runs on Amplify's SSR compute, where each request may land on a
 * different Lambda instance. State therefore cannot live in memory, and every
 * function here is async. The page and action call sites are the only consumers,
 * so the storage shape stays behind this file.
 */

export const DEMO_PATIENT_ID = "patient-demo";
export const REQUEST_TTL_MINUTES = 15;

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

const SEED = seedNetwork as {
  merchants: SeedMerchant[];
  couriers: SeedCourier[];
};

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

/** Sortable key fragment so DynamoDB returns newest-first ranges correctly. */
function stamp(iso: string): string {
  return iso.replace(/[:.]/g, "-");
}

function pad(n: number): string {
  return String(n).padStart(4, "0");
}

let seedChecked = false;

/**
 * Writes the demo network once. Idempotent, so concurrent cold starts are safe:
 * the marker item is written last and each merchant write replaces itself.
 */
export async function ensureSeeded(): Promise<void> {
  if (seedChecked) return;
  const marker = await getItem<{ at: string }>("SYSTEM", "SEED");
  if (marker) {
    seedChecked = true;
    return;
  }

  for (const [index, m] of SEED.merchants.entries()) {
    const merchant: Merchant = {
      id: `mrc_${index + 1}`,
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
    };
    await putItem(key.merchant(merchant.id), "PROFILE", "merchant", merchant);
  }

  for (const [index, c] of SEED.couriers.entries()) {
    const courier: Courier = {
      id: `cur_${index + 1}`,
      slug: c.slug,
      name: c.name,
      vehicle: c.vehicle,
      online: c.online,
    };
    await putItem(key.courier(courier.id), "PROFILE", "courier", courier);
  }

  await putItem("SYSTEM", "SEED", "system", { at: nowIso() });
  seedChecked = true;
}

/* -------------------------------------------------------------------------- */
/* Merchants and couriers                                                      */
/* -------------------------------------------------------------------------- */

export async function listMerchants(): Promise<Merchant[]> {
  await ensureSeeded();
  const merchants = await scanType<Merchant>("merchant");
  return merchants.sort((a, b) => a.name.localeCompare(b.name));
}

export async function merchantById(id: Id): Promise<Merchant | null> {
  return getItem<Merchant>(key.merchant(id), "PROFILE");
}

export async function merchantBySlug(slug: string): Promise<Merchant | null> {
  const merchants = await listMerchants();
  return merchants.find((m) => m.slug === slug) ?? null;
}

export async function setMerchantOnline(
  merchantId: Id,
  online: boolean,
  actor: SessionActor,
): Promise<void> {
  if (actor.role !== "admin" && actor.merchantId !== merchantId) {
    throw new ForbiddenError("You can only change your own store.");
  }
  const merchant = await merchantById(merchantId);
  if (!merchant) return;
  merchant.online = online;
  await putItem(key.merchant(merchantId), "PROFILE", "merchant", merchant);
}

export async function listCouriers(): Promise<Courier[]> {
  await ensureSeeded();
  return scanType<Courier>("courier");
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

export async function createPrescription(params: {
  actor: SessionActor;
  imageUrl: string;
  extraction: ExtractionInput;
  extractionMode?: "bedrock" | "fixture";
}): Promise<Prescription> {
  if (params.actor.role !== "patient") {
    throw new ForbiddenError("Only a patient can upload a prescription.");
  }

  const prescription: Prescription = {
    id: newId("rx"),
    patientId: params.actor.sub,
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
  await putItem(key.prescription(prescription.id), "META", "prescription", prescription);

  // Index the scan so /api/scans can decide whether this actor may see it,
  // instead of relying on an unguessable URL as the only control.
  const scanPrefix = "/api/scans/";
  if (prescription.imageUrl.startsWith(scanPrefix)) {
    await putItem(key.scan(prescription.imageUrl.slice(scanPrefix.length)), "OWNER", "scan_index", {
      prescriptionId: prescription.id,
    });
  }

  for (const [index, line] of params.extraction.items.entries()) {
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
      confirmed: line.confidence >= 0.6 && match.drug !== null,
    };
    await putItem(
      key.prescription(prescription.id),
      `ITEM#${pad(item.lineNo)}`,
      "prescription_item",
      item,
    );
    // Index so a line can be corrected from its own id without scanning.
    await putItem(`ITEM#${item.id}`, "OWNER", "item_index", {
      prescriptionId: prescription.id,
      lineNo: item.lineNo,
    });
  }

  return prescription;
}

export async function getPrescription(id: Id): Promise<Prescription | null> {
  return getItem<Prescription>(key.prescription(id), "META");
}

export async function listPrescriptionItems(prescriptionId: Id): Promise<PrescriptionItem[]> {
  const items = await queryPk<PrescriptionItem>(key.prescription(prescriptionId), "ITEM#");
  return items.sort((a, b) => a.lineNo - b.lineNo);
}

export async function confirmItem(
  itemId: Id,
  patch: {
    name?: string;
    strength?: string | null;
    quantity?: number | null;
    drugId?: string | null;
  },
  actor: SessionActor,
): Promise<PrescriptionItem | null> {
  const index = await getItem<{ prescriptionId: string; lineNo: number }>(
    `ITEM#${itemId}`,
    "OWNER",
  );
  if (!index) return null;
  const prescription = await getPrescription(index.prescriptionId);
  if (!prescription) return null;
  if (actor.role !== "admin" && actor.sub !== prescription.patientId) {
    throw new ForbiddenError("This prescription belongs to another patient.");
  }

  const item = await getItem<PrescriptionItem>(
    key.prescription(index.prescriptionId),
    `ITEM#${pad(index.lineNo)}`,
  );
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
  await putItem(
    key.prescription(item.prescriptionId),
    `ITEM#${pad(item.lineNo)}`,
    "prescription_item",
    item,
  );
  return item;
}

export async function pendingItemCount(prescriptionId: Id): Promise<number> {
  const items = await listPrescriptionItems(prescriptionId);
  return items.filter((i) => !i.confirmed).length;
}

/* -------------------------------------------------------------------------- */
/* Sourcing requests                                                           */
/* -------------------------------------------------------------------------- */

export async function createSourcingRequest(params: {
  prescriptionId: Id;
  actor: SessionActor;
  radiusKm?: number;
}): Promise<SourcingRequest> {
  await ensureSeeded();
  const prescription = await getPrescription(params.prescriptionId);
  if (!prescription) throw new NotFoundError("Prescription not found");
  if (params.actor.role !== "admin" && params.actor.sub !== prescription.patientId) {
    throw new ForbiddenError("This prescription belongs to another patient.");
  }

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
  await putItem(key.request(request.id), "META", "request", request);
  await putItem(
    key.prescription(prescription.id),
    `REQUEST#${stamp(request.createdAt)}#${request.id}`,
    "prescription_request",
    { requestId: request.id, createdAt: request.createdAt },
  );

  prescription.status = "broadcast";
  await putItem(key.prescription(prescription.id), "META", "prescription", prescription);

  const merchants = await listMerchants();
  const notifiedAt = nowIso();

  // Fan out in parallel: each store needs two independent writes, and a demo
  // request reaching six stores should not cost twelve round trips in series.
  await Promise.all(
    merchants
      .filter((merchant) => merchant.online)
      .map(async (merchant) => {
        const recipient: RequestRecipient = {
          id: newId("rcp"),
          requestId: request.id,
          merchantId: merchant.id,
          state: "notified",
          notifiedAt,
          respondedAt: null,
        };
        await putItem(key.request(request.id), `RCPT#${merchant.id}`, "recipient", recipient);
        // Denormalised inbox row so a store can list its requests in one query.
        await putItem(
          key.merchant(merchant.id),
          `REQ#${stamp(request.createdAt)}#${request.id}`,
          "merchant_inbox",
          { requestId: request.id, createdAt: request.createdAt },
        );
      }),
  );

  return request;
}

export async function getRequest(id: Id): Promise<SourcingRequest | null> {
  const request = await getItem<SourcingRequest>(key.request(id), "META");
  if (!request) return null;

  if (request.status === "collecting" && new Date(request.expiresAt).getTime() < Date.now()) {
    request.status = "expired";
    await putItem(key.request(id), "META", "request", request);
  }
  return request;
}

export async function listRecipients(requestId: Id): Promise<RequestRecipient[]> {
  return queryPk<RequestRecipient>(key.request(requestId), "RCPT#");
}

export async function recipientFor(
  requestId: Id,
  merchantId: Id,
): Promise<RequestRecipient | null> {
  return getItem<RequestRecipient>(key.request(requestId), `RCPT#${merchantId}`);
}

export async function markRecipientViewed(requestId: Id, merchantId: Id): Promise<void> {
  const recipient = await recipientFor(requestId, merchantId);
  if (!recipient || recipient.state !== "notified") return;
  recipient.state = "viewed";
  await putItem(key.request(requestId), `RCPT#${merchantId}`, "recipient", recipient);
}

export interface InboxEntry {
  request: SourcingRequest;
  prescription: Prescription;
  items: PrescriptionItem[];
  recipient: RequestRecipient;
  hasOffer: boolean;
}

export async function inboxForMerchant(merchantId: Id): Promise<InboxEntry[]> {
  const rows = await queryPk<{ requestId: string }>(key.merchant(merchantId), "REQ#");

  const loaded = await Promise.all(
    rows.map(async (row): Promise<InboxEntry | null> => {
      const request = await getRequest(row.requestId);
      if (!request) return null;
      const [prescription, recipient, offer] = await Promise.all([
        getPrescription(request.prescriptionId),
        recipientFor(request.id, merchantId),
        getItem<Offer>(key.request(request.id), `OFFER#${merchantId}`),
      ]);
      if (!prescription || !recipient) return null;

      return {
        request,
        prescription,
        items: await listPrescriptionItems(prescription.id),
        recipient,
        hasOffer: Boolean(offer),
      };
    }),
  );

  const entries = loaded.filter((entry): entry is InboxEntry => entry !== null);
  return entries.sort(
    (a, b) => new Date(b.request.createdAt).getTime() - new Date(a.request.createdAt).getTime(),
  );
}

/* -------------------------------------------------------------------------- */
/* Offers                                                                      */
/* -------------------------------------------------------------------------- */

export async function submitOffer(params: {
  requestId: Id;
  actor: SessionActor;
  lines: OfferLine[];
  note?: string | null;
}): Promise<Offer> {
  if (params.actor.role !== "pharmacy" || !params.actor.merchantId) {
    throw new ForbiddenError("Only pharmacy staff can answer a request.");
  }
  const merchantId = params.actor.merchantId;

  const request = await getRequest(params.requestId);
  if (!request) throw new NotFoundError("Request not found");
  const recipient = await recipientFor(params.requestId, merchantId);
  if (!recipient) throw new ForbiddenError("This request was not sent to your pharmacy.");
  if (request.status !== "collecting") {
    throw new ConflictError("This request is no longer accepting offers.");
  }

  const existing = await getItem<Offer>(key.request(params.requestId), `OFFER#${merchantId}`);

  const offer: Offer = existing ?? {
    id: newId("off"),
    requestId: params.requestId,
    merchantId,
    lines: [],
    note: null,
    createdAt: nowIso(),
  };

  offer.lines = params.lines;
  offer.note = params.note ?? null;
  offer.createdAt = nowIso();

  await putItem(key.request(params.requestId), `OFFER#${merchantId}`, "offer", offer);

  // Index so checkout can go from an offer id straight to its request.
  await putItem(key.offer(offer.id), "OWNER", "offer_index", {
    requestId: params.requestId,
    merchantId,
  });

  recipient.state = "responded";
  recipient.respondedAt = nowIso();
  await putItem(key.request(params.requestId), `RCPT#${merchantId}`, "recipient", recipient);

  return offer;
}

export async function listOfferSummaries(requestId: Id): Promise<OfferSummary[]> {
  const request = await getRequest(requestId);
  if (!request) return [];

  const [items, offers] = await Promise.all([
    listPrescriptionItems(request.prescriptionId),
    queryPk<Offer>(key.request(requestId), "OFFER#"),
  ]);

  const summaries = await Promise.all(
    offers.map(async (offer) => {
      const merchant = await merchantById(offer.merchantId);
      return merchant ? summariseOffer(offer, merchant, items) : null;
    }),
  );
  return summaries.filter((summary): summary is OfferSummary => summary !== null);
}

/* -------------------------------------------------------------------------- */
/* Orders                                                                      */
/* -------------------------------------------------------------------------- */

export async function createOrder(params: { offerId: Id; actor: SessionActor }): Promise<Order> {
  if (params.actor.role !== "patient") {
    throw new ForbiddenError("Only a patient can place an order.");
  }

  // Resolve the offer through its index rather than scanning every request.
  const index = await getItem<{ requestId: string; merchantId: string }>(
    key.offer(params.offerId),
    "OWNER",
  );
  if (!index) throw new Error("Offer not found");

  const offer = await getItem<Offer>(key.request(index.requestId), `OFFER#${index.merchantId}`);
  const request = await getRequest(index.requestId);
  if (!offer || !request) throw new NotFoundError("Offer not found");
  if (request.patientId !== params.actor.sub) {
    throw new ForbiddenError("This offer belongs to another patient.");
  }

  const items = await listPrescriptionItems(request.prescriptionId);
  const available = offer.lines.filter((l) => l.available && (l.unitPriceNgn ?? 0) > 0);

  const order: Order = {
    id: newId("ord"),
    requestId: request.id,
    prescriptionId: request.prescriptionId,
    patientId: params.actor.sub,
    merchantId: offer.merchantId,
    status: "awaiting_payment",
    itemsTotalNgn: 0,
    deliveryFeeNgn: DELIVERY_FEE_NGN,
    totalNgn: 0,
    paidAt: null,
    deliveredAt: null,
    paymentRef: null,
    createdAt: nowIso(),
  };

  let total = 0;
  const orderItems: OrderItem[] = [];
  for (const offerLine of available) {
    const item = items.find((i) => i.id === offerLine.prescriptionItemId);
    if (!item) continue;
    const unitPrice = offerLine.unitPriceNgn ?? 0;
    const quantity = offerLine.quantity || item.quantity || 1;
    total += unitPrice * quantity;

    orderItems.push({
      id: newId("oit"),
      orderId: order.id,
      prescriptionItemId: item.id,
      name: item.name,
      strength: item.strength,
      quantity,
      unitPriceNgn: unitPrice,
    });
  }

  await Promise.all(
    orderItems.map((orderItem, index) =>
      putItem(key.order(order.id), `ITEM#${pad(index + 1)}`, "order_item", orderItem),
    ),
  );

  order.itemsTotalNgn = total;
  order.totalNgn = total + DELIVERY_FEE_NGN;

  await putItem(key.order(order.id), "META", "order", order);

  // Index rows so both sides can list their orders with one query each.
  await putItem(
    key.patient(order.patientId),
    `ORDER#${stamp(order.createdAt)}#${order.id}`,
    "patient_order",
    { orderId: order.id, createdAt: order.createdAt },
  );
  await putItem(
    key.merchant(order.merchantId),
    `ORDER#${stamp(order.createdAt)}#${order.id}`,
    "merchant_order",
    { orderId: order.id, createdAt: order.createdAt },
  );

  await recordEvent(order, "system", "awaiting_payment", "Order created, waiting for payment.");

  const prescription = await getPrescription(request.prescriptionId);
  if (prescription) {
    prescription.status = "ordered";
    await putItem(key.prescription(prescription.id), "META", "prescription", prescription);
  }

  return order;
}

export async function getOrder(id: Id): Promise<Order | null> {
  return getItem<Order>(key.order(id), "META");
}

export async function listOrderItems(orderId: Id): Promise<OrderItem[]> {
  return queryPk<OrderItem>(key.order(orderId), "ITEM#");
}

export async function listOrderEvents(orderId: Id): Promise<OrderEvent[]> {
  const events = await queryPk<OrderEvent>(key.order(orderId), "EVENT#");
  return events.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export async function listOrdersForPatient(patientId: Id = DEMO_PATIENT_ID): Promise<Order[]> {
  const rows = await queryPk<{ orderId: string }>(key.patient(patientId), "ORDER#");
  const orders: Order[] = [];
  for (const row of rows) {
    const order = await getOrder(row.orderId);
    if (order) orders.push(order);
  }
  return orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function listOrdersForMerchant(merchantId: Id): Promise<Order[]> {
  const rows = await queryPk<{ orderId: string }>(key.merchant(merchantId), "ORDER#");
  const orders: Order[] = [];
  for (const row of rows) {
    const order = await getOrder(row.orderId);
    if (order) orders.push(order);
  }
  return orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

async function recordEvent(
  order: Order,
  actor: OrderEvent["actor"],
  status: OrderStatus,
  message: string,
): Promise<OrderEvent> {
  const event: OrderEvent = {
    id: newId("evt"),
    orderId: order.id,
    actor,
    status,
    message,
    createdAt: nowIso(),
  };
  await putItem(
    key.order(order.id),
    `EVENT#${stamp(event.createdAt)}#${event.id}`,
    "order_event",
    event,
  );
  return event;
}

/**
 * Payment is idempotent: a double-submit writes one payment marker and returns
 * the same paid order instead of recording the event twice. The marker is the
 * seam a real gateway webhook would use, keyed by the provider reference.
 */
export async function payOrder(orderId: Id, actor: SessionActor): Promise<Order | null> {
  const order = await getOrder(orderId);
  if (!order) return null;

  if (order.status !== "awaiting_payment") {
    if (order.paidAt) return order;
    throw new ConflictError("This order is not waiting for payment.");
  }
  if (actor.role !== "patient" || order.patientId !== actor.sub) {
    throw new ForbiddenError("This order belongs to another patient.");
  }

  const claimed = await putItemIfAbsent(key.order(orderId), "PAYMENT", "payment", {
    at: nowIso(),
    actorId: actor.sub,
  });
  if (!claimed) {
    return getOrder(orderId);
  }

  return advanceOrder(orderId, actor);
}

/** Maps a session role onto the audit actor recorded with each event. */
function eventActor(actor: SessionActor): OrderEvent["actor"] {
  switch (actor.role) {
    case "pharmacy":
      return "merchant";
    case "rider":
      return "courier";
    case "patient":
      return "patient";
    case "admin":
      return "system";
  }
}

export async function advanceOrder(orderId: Id, actor: SessionActor): Promise<Order | null> {
  const order = await getOrder(orderId);
  if (!order) return null;

  const delivery = await getDelivery(orderId);
  const check = checkTransition({ order, delivery, actor });
  if (!check.ok) {
    if (check.reason === "terminal") return order;
    throw new ForbiddenError(REFUSAL_MESSAGES[check.reason]);
  }

  const next = check.next;
  const at = nowIso();
  order.status = next;
  if (next === "paid") {
    order.paidAt = at;
    // A real gateway reference arrives from the provider webhook. Recording one
    // here keeps the order shape identical once Paystack is wired in.
    order.paymentRef = `pay_sim_${newId("ref").slice(4)}`;
  }
  if (next === "delivered") order.deliveredAt = at;

  if (next === "ready_for_pickup") {
    await ensureDelivery(order.id);
  }
  if (next === "picked_up") {
    const current = await ensureDelivery(order.id);
    current.pickedUpAt = at;
    await putItem(key.order(order.id), "DELIVERY", "delivery", current);
  }
  if (next === "delivered") {
    const current = await ensureDelivery(order.id);
    current.deliveredAt = at;
    await putItem(key.order(order.id), "DELIVERY", "delivery", current);
  }

  await putItem(key.order(order.id), "META", "order", order);
  await recordEvent(order, eventActor(actor), next, check.message);
  return order;
}

export async function cancelOrder(orderId: Id, actor: SessionActor): Promise<Order | null> {
  const order = await getOrder(orderId);
  if (!order) return null;
  if (order.status === "delivered" || order.status === "cancelled") return order;

  if (!canCancel(order, actor)) {
    throw new ForbiddenError("This order can no longer be cancelled.");
  }

  order.status = "cancelled";
  await putItem(key.order(order.id), "META", "order", order);
  await recordEvent(order, eventActor(actor), "cancelled", "Order cancelled.");
  return order;
}

/* -------------------------------------------------------------------------- */
/* Deliveries                                                                  */
/* -------------------------------------------------------------------------- */

async function ensureDelivery(orderId: Id): Promise<Delivery> {
  const existing = await getItem<Delivery>(key.order(orderId), "DELIVERY");
  if (existing) return existing;

  const delivery: Delivery = {
    id: newId("dlv"),
    orderId,
    courierId: null,
    claimedAt: null,
    pickedUpAt: null,
    deliveredAt: null,
  };
  await putItem(key.order(orderId), "DELIVERY", "delivery", delivery);
  return delivery;
}

export async function getDelivery(orderId: Id): Promise<Delivery | null> {
  return getItem<Delivery>(key.order(orderId), "DELIVERY");
}

export interface AvailablePackage {
  order: Order;
  merchant: Merchant;
  itemCount: number;
}

export async function listAvailablePackages(): Promise<AvailablePackage[]> {
  const orders = await scanType<Order>("order");

  const results = await Promise.all(
    orders
      .filter((order) => order.status === "ready_for_pickup")
      .map(async (order) => {
        const [merchant, items] = await Promise.all([
          merchantById(order.merchantId),
          listOrderItems(order.id),
        ]);
        return merchant ? { order, merchant, itemCount: items.length } : null;
      }),
  );

  return results
    .filter((entry): entry is AvailablePackage => entry !== null)
    .sort((a, b) => new Date(a.order.createdAt).getTime() - new Date(b.order.createdAt).getTime());
}

export async function claimDelivery(orderId: Id, actor: SessionActor): Promise<Order | null> {
  if (actor.role !== "rider" || !actor.courierId) {
    throw new ForbiddenError("Only a rider can claim a delivery.");
  }

  const order = await getOrder(orderId);
  if (!order) return null;
  if (order.status !== "ready_for_pickup") {
    throw new ConflictError("This package is not waiting for a rider.");
  }

  const delivery = await ensureDelivery(orderId);
  if (delivery.courierId) {
    throw new ConflictError("Another rider has already claimed this package.");
  }

  // Two riders can hit Claim at the same instant on different instances.
  // The marker turns that race into one winner and one readable refusal.
  const claimed = await putItemIfAbsent(key.order(orderId), "CLAIM", "delivery_claim", {
    courierId: actor.courierId,
    at: nowIso(),
  });
  if (!claimed) {
    throw new ConflictError("Another rider has already claimed this package.");
  }

  const courierId = actor.courierId;
  delivery.courierId = courierId;
  delivery.claimedAt = nowIso();
  await putItem(key.order(orderId), "DELIVERY", "delivery", delivery);

  order.status = "assigned";
  await putItem(key.order(orderId), "META", "order", order);
  await recordEvent(order, "courier", "assigned", "A rider has claimed your package.");

  await putItem(
    key.courier(courierId),
    `ORDER#${stamp(order.createdAt)}#${order.id}`,
    "courier_order",
    { orderId: order.id, createdAt: order.createdAt },
  );

  return order;
}

export async function deliveriesForCourier(courierId: Id): Promise<Order[]> {
  const rows = await queryPk<{ orderId: string }>(key.courier(courierId), "ORDER#");
  const orders: Order[] = [];
  for (const row of rows) {
    const order = await getOrder(row.orderId);
    if (order) orders.push(order);
  }
  return orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/* -------------------------------------------------------------------------- */
/* Access control for stored scans                                             */
/* -------------------------------------------------------------------------- */

/**
 * A scan is readable by the patient who uploaded it and by pharmacies the
 * request was actually sent to. The object key is unguessable, but that is not
 * an access control, so the check happens on every byte served.
 */
export async function canReadScan(actor: SessionActor, objectKey: string): Promise<boolean> {
  const index = await getItem<{ prescriptionId: string }>(key.scan(objectKey), "OWNER");
  if (!index) return false;
  if (actor.role === "admin") return true;

  const prescription = await getPrescription(index.prescriptionId);
  if (!prescription) return false;
  if (actor.role === "patient") return prescription.patientId === actor.sub;
  if (actor.role !== "pharmacy" || !actor.merchantId) return false;

  const requests = await queryPk<{ requestId: string }>(
    key.prescription(prescription.id),
    "REQUEST#",
  );
  for (const row of requests) {
    if (await recipientFor(row.requestId, actor.merchantId)) return true;
  }
  return false;
}

/* -------------------------------------------------------------------------- */
/* Demo helpers                                                                */
/* -------------------------------------------------------------------------- */

export async function merchantStats(merchantId: Id) {
  const inbox = await inboxForMerchant(merchantId);
  const orders = await listOrdersForMerchant(merchantId);
  return {
    incoming: inbox.filter((e) => !e.hasOffer && e.request.status === "collecting").length,
    toPack: orders.filter((o) => o.status === "paid" || o.status === "packing").length,
    delivered: orders.filter((o) => o.status === "delivered").length,
  };
}

/** Clears demo activity while leaving the seeded network in place. */
export async function resetDemoData(): Promise<void> {
  const types = [
    "prescription",
    "prescription_item",
    "request",
    "recipient",
    "offer",
    "order",
    "order_item",
    "order_event",
    "delivery",
    "merchant_inbox",
    "merchant_order",
    "patient_order",
    "courier_order",
    "payment",
    "delivery_claim",
  ] as const;

  for (const type of types) {
    await deleteByType(type);
  }
  await deleteByType("item_index");
  await deleteByType("offer_index");
  await deleteByType("scan_index");
  await deleteByType("prescription_request");

  seedChecked = false;
  await ensureSeeded();
}
