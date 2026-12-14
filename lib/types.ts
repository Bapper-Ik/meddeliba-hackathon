/**
 * Domain types for medDeliba.
 *
 * The shape here is the contract between the pages, the sourcing engine and
 * whatever persistence layer sits underneath. It is deliberately storage
 * agnostic: `lib/store.ts` holds an in-memory implementation for the demo and a
 * Postgres implementation can satisfy the same signatures.
 */

export type Id = string;

export type Iso = string;

/* -------------------------------------------------------------------------- */
/* Catalogue                                                                   */
/* -------------------------------------------------------------------------- */

export type DrugForm =
  | "tablet"
  | "capsule"
  | "syrup"
  | "injection"
  | "cream"
  | "drops"
  | "inhaler"
  | "sachet";

export interface Drug {
  id: string;
  /** Generic name, the vocabulary extracted lines are matched against. */
  name: string;
  strength: string;
  form: DrugForm;
  category: string;
}

/* -------------------------------------------------------------------------- */
/* Merchants                                                                   */
/* -------------------------------------------------------------------------- */

export interface Merchant {
  id: string;
  slug: string;
  name: string;
  area: string;
  city: string;
  address: string;
  phone: string;
  opens: string;
  closes: string;
  /** True while the pharmacist is behind the counter and can answer requests. */
  online: boolean;
  verified: boolean;
}

export interface Courier {
  id: string;
  slug: string;
  name: string;
  vehicle: "motorbike" | "bicycle" | "car";
  online: boolean;
}

/* -------------------------------------------------------------------------- */
/* Prescriptions                                                               */
/* -------------------------------------------------------------------------- */

export type PrescriptionStatus = "uploaded" | "extracted" | "broadcast" | "ordered" | "archived";

/** One line as the model read it off the page, before any human correction. */
export interface ExtractedLine {
  rawText: string;
  name: string;
  strength: string | null;
  form: DrugForm | null;
  quantity: number | null;
  dosage: string | null;
  /** 0..1. Below 0.6 the patient is asked to confirm before broadcasting. */
  confidence: number;
}

export interface PrescriptionItem {
  id: Id;
  prescriptionId: Id;
  /** Position on the page, so the merchant can compare against the scan. */
  lineNo: number;
  rawText: string;
  name: string;
  strength: string | null;
  form: DrugForm | null;
  quantity: number | null;
  dosage: string | null;
  confidence: number;
  /** Matched catalogue entry, or null when the line needs a human choice. */
  drugId: string | null;
  /** True once the patient has confirmed or corrected a low-confidence line. */
  confirmed: boolean;
}

export interface Prescription {
  id: Id;
  patientId: Id;
  /** Path or data URL of the uploaded scan; shown to merchants beside the lines. */
  imageUrl: string;
  status: PrescriptionStatus;
  /** Whether the lines came from the model or from the sample fallback. */
  extractionMode: "bedrock" | "fixture";
  prescriberName: string | null;
  prescriberClinic: string | null;
  prescribedOn: string | null;
  unreadable: string[];
  notes: string | null;
  createdAt: Iso;
}

/* -------------------------------------------------------------------------- */
/* Sourcing requests                                                           */
/* -------------------------------------------------------------------------- */

export type RequestStatus = "collecting" | "ready" | "expired" | "converted";

export type RecipientState = "notified" | "viewed" | "responded" | "declined";

export interface SourcingRequest {
  id: Id;
  prescriptionId: Id;
  patientId: Id;
  status: RequestStatus;
  /** How far afield to notify, in kilometres. */
  radiusKm: number;
  createdAt: Iso;
  /** After this the request stops accepting offers and the patient is prompted. */
  expiresAt: Iso;
}

export interface RequestRecipient {
  id: Id;
  requestId: Id;
  merchantId: Id;
  state: RecipientState;
  notifiedAt: Iso;
  respondedAt: Iso | null;
}

/** A merchant's answer for one line of the prescription. */
export interface OfferLine {
  prescriptionItemId: Id;
  available: boolean;
  quantity: number;
  /** Naira, per unit. Null when the line is unavailable. */
  unitPriceNgn: number | null;
}

export interface Offer {
  id: Id;
  requestId: Id;
  merchantId: Id;
  lines: OfferLine[];
  /** Free-text the pharmacist wants the patient to see. */
  note: string | null;
  createdAt: Iso;
}

/* -------------------------------------------------------------------------- */
/* Orders                                                                      */
/* -------------------------------------------------------------------------- */

export type OrderStatus =
  | "awaiting_payment"
  | "paid"
  | "packing"
  | "ready_for_pickup"
  | "assigned"
  | "picked_up"
  | "delivering"
  | "delivered"
  | "cancelled";

export interface OrderItem {
  id: Id;
  orderId: Id;
  prescriptionItemId: Id;
  name: string;
  strength: string | null;
  quantity: number;
  unitPriceNgn: number;
}

export interface Order {
  id: Id;
  requestId: Id;
  prescriptionId: Id;
  patientId: Id;
  merchantId: Id;
  status: OrderStatus;
  itemsTotalNgn: number;
  deliveryFeeNgn: number;
  totalNgn: number;
  paidAt: Iso | null;
  deliveredAt: Iso | null;
  /** Gateway reference for the payment, recorded when the order is paid. */
  paymentRef: string | null;
  createdAt: Iso;
}

export type OrderEventActor = "patient" | "merchant" | "courier" | "system";

export interface OrderEvent {
  id: Id;
  orderId: Id;
  actor: OrderEventActor;
  status: OrderStatus;
  message: string;
  createdAt: Iso;
}

export interface Delivery {
  id: Id;
  orderId: Id;
  courierId: Id | null;
  claimedAt: Iso | null;
  pickedUpAt: Iso | null;
  deliveredAt: Iso | null;
}

/* -------------------------------------------------------------------------- */
/* Derived views                                                               */
/* -------------------------------------------------------------------------- */

/** A merchant's offer with the numbers the patient actually compares. */
export interface OfferSummary {
  offer: Offer;
  merchant: Merchant;
  /** How many of the prescription's lines this store can fill. */
  coveredLines: number;
  totalLines: number;
  coverage: number;
  /** Sum of available lines at the offered prices. */
  itemsTotalNgn: number;
  /** Lines this store cannot fill, for display and partial-order decisions. */
  missingItemIds: Id[];
}
