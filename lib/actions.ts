"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  advanceOrder,
  claimDelivery,
  confirmItem,
  createOrder,
  createPrescription,
  createSourcingRequest,
  DEMO_PATIENT_ID,
  merchantBySlug,
  pendingItemCount,
  setMerchantOnline,
  submitOffer,
} from "@/lib/store";
import {
  extractionMode,
  extractWithBedrock,
  SAMPLE_PRESCRIPTION,
  type ImageInput,
} from "@/lib/extraction";
import { putScan, scanKey } from "@/lib/s3";
import type { OfferLine } from "@/lib/types";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Sends the patient back to the upload screen with a readable reason. */
function failUpload(message: string): never {
  redirect(`/prescriptions/new?error=${encodeURIComponent(message)}`);
}

/** Naira amount typed into the merchant's price box, or null when unusable. */
function parseNaira(raw: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₦,\s]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

/**
 * The patient's only required action: hand over a photo of the prescription.
 *
 * The model call happens here, on the server, so credentials never reach the
 * browser. If Bedrock is unavailable the sample is used and the review screen
 * says so plainly — an honest fallback beats a silent one.
 */
export async function uploadPrescriptionAction(formData: FormData): Promise<void> {
  const file = formData.get("prescription");
  const useSample = formData.get("sample") === "1";

  let imageUrl = "";
  let extraction = SAMPLE_PRESCRIPTION;
  let mode: "bedrock" | "fixture" = "fixture";

  if (!useSample) {
    if (!(file instanceof File) || file.size === 0) {
      failUpload("Choose a photo of the prescription first.");
    }
    if (file.size > MAX_IMAGE_BYTES) {
      failUpload("That image is larger than 8 MB. Try a smaller photo.");
    }

    const mediaType = (file.type || "image/jpeg") as ImageInput["mediaType"];
    const bytes = Buffer.from(await file.arrayBuffer());
    const extension =
      mediaType === "image/jpeg" ? "jpg" : mediaType.split("/")[1] || "jpg";

    // The bytes go to S3: prescriptions are megabytes, and a DynamoDB item is
    // capped at 400 KB. The merchant preview then streams the same object back.
    try {
      const key = scanKey(extension);
      await putScan(key, bytes, mediaType);
      imageUrl = `/api/scans/${key}`;
    } catch (error) {
      console.error("[scan] upload failed:", error);
      failUpload(
        "We could not store your prescription photo. Please try again in a moment.",
      );
    }

    if (extractionMode() === "bedrock") {
      try {
        extraction = await extractWithBedrock({
          base64: bytes.toString("base64"),
          mediaType,
        });
        mode = "bedrock";
      } catch (error) {
        console.error("[extraction] Bedrock failed, using sample:", error);
        extraction = SAMPLE_PRESCRIPTION;
        mode = "fixture";
      }
    }
  } else {
    // The sample needs a stand-in image so the merchant preview is not empty.
    imageUrl = "/sample-prescription.svg";
  }

  if (extraction.items.length === 0) {
    failUpload(
      "No medicines could be read from that image. Try a clearer, well-lit photo.",
    );
  }

  const prescription = await createPrescription({
    patientId: DEMO_PATIENT_ID,
    imageUrl,
    extraction,
    extractionMode: mode,
  });

  redirect(`/prescriptions/${prescription.id}`);
}

/** Patient corrects one extracted line. */
export async function confirmLineAction(formData: FormData): Promise<void> {
  const itemId = String(formData.get("itemId") ?? "");
  const prescriptionId = String(formData.get("prescriptionId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const strength = String(formData.get("strength") ?? "").trim();

  if (itemId) {
    await confirmItem(itemId, {
      name: name || undefined,
      strength: strength || null,
    });
  }

  revalidatePath(`/prescriptions/${prescriptionId}`);
}

/**
 * Broadcasts the confirmed prescription to online pharmacies and sends the
 * patient to the live offers screen.
 */
export async function broadcastAction(formData: FormData): Promise<void> {
  const prescriptionId = String(formData.get("prescriptionId") ?? "");
  if (!prescriptionId) throw new Error("Missing prescription");

  if ((await pendingItemCount(prescriptionId)) > 0) {
    throw new Error("Confirm every flagged line before sending the request.");
  }

  const request = await createSourcingRequest({ prescriptionId });
  redirect(`/requests/${request.id}`);
}

/** Merchant answers a request, line by line. */
export async function submitOfferAction(formData: FormData): Promise<void> {
  const requestId = String(formData.get("requestId") ?? "");
  const merchantSlug = String(formData.get("merchantSlug") ?? "");
  const merchant = await merchantBySlug(merchantSlug);
  if (!merchant) throw new Error("Unknown merchant");

  const itemIds = formData.getAll("itemId").map(String);
  const lines: OfferLine[] = itemIds.map((itemId) => {
    const available = formData.get(`available:${itemId}`) === "on";
    const quantity = Number(formData.get(`quantity:${itemId}`) ?? 0);
    const unitPrice = parseNaira(String(formData.get(`price:${itemId}`) ?? ""));
    return {
      prescriptionItemId: itemId,
      available: available && unitPrice !== null,
      quantity: Number.isFinite(quantity) && quantity > 0 ? Math.round(quantity) : 1,
      unitPriceNgn: available ? unitPrice : null,
    };
  });

  await submitOffer({
    requestId,
    merchantId: merchant.id,
    lines,
    note: String(formData.get("note") ?? "").trim() || null,
  });

  revalidatePath(`/pharmacy/${merchantSlug}`);
}

/** Patient picks the store whose offer they want. */
export async function chooseOfferAction(formData: FormData): Promise<void> {
  const offerId = String(formData.get("offerId") ?? "");
  if (!offerId) throw new Error("Missing offer");

  const order = await createOrder({ offerId });
  redirect(`/orders/${order.id}`);
}

/** Simulated payment. Flips the order to paid and notifies the pharmacy. */
export async function payOrderAction(formData: FormData): Promise<void> {
  const orderId = String(formData.get("orderId") ?? "");
  if (!orderId) throw new Error("Missing order");
  await advanceOrder(orderId, "patient");
  revalidatePath(`/orders/${orderId}`);
}

/** Merchant or courier moves the order to its next state. */
export async function advanceOrderAction(formData: FormData): Promise<void> {
  const orderId = String(formData.get("orderId") ?? "");
  const actor = String(formData.get("actor") ?? "merchant") as "merchant" | "courier";
  const back = String(formData.get("back") ?? "/orders");
  if (!orderId) throw new Error("Missing order");

  await advanceOrder(orderId, actor);
  revalidatePath(back);
  revalidatePath(`/orders/${orderId}`);
}

/** Merchant flips themselves online or offline. */
export async function toggleOnlineAction(formData: FormData): Promise<void> {
  const merchantSlug = String(formData.get("merchantSlug") ?? "");
  const merchant = await merchantBySlug(merchantSlug);
  if (!merchant) throw new Error("Unknown merchant");

  await setMerchantOnline(merchant.id, !merchant.online);
  revalidatePath("/pharmacy");
  revalidatePath(`/pharmacy/${merchantSlug}`);
}

/** Rider claims a packed order. */
export async function claimDeliveryAction(formData: FormData): Promise<void> {
  const orderId = String(formData.get("orderId") ?? "");
  const courierSlug = String(formData.get("courierSlug") ?? "courier-tunde");
  const courierId = courierSlug === "courier-nneka" ? "cur_2" : "cur_1";
  if (!orderId) throw new Error("Missing order");

  await claimDelivery(orderId, courierId);
  revalidatePath("/courier");
}
