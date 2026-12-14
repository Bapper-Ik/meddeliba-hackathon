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
  merchantBySlug,
  payOrder,
  pendingItemCount,
  setMerchantOnline,
  submitOffer,
} from "@/lib/store";
import {
  extractWithBedrock,
  extractionMode,
  SAMPLE_PRESCRIPTION,
  type ImageInput,
} from "@/lib/extraction";
import { putScan, scanKey } from "@/lib/s3";
import { AppError, ForbiddenError, ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { extensionForType, MAX_IMAGE_BYTES, sniffImageType } from "@/lib/images";
import {
  requireActor,
  requirePharmacy,
  requirePatient,
  requireRider,
  safeNextPath,
} from "@/lib/auth/guard";
import {
  correctionSchema,
  idSchema,
  merchantSlugSchema,
  noteSchema,
  offerLineSchema,
  parseNairaInput,
  parseQuantityInput,
} from "@/lib/validation";
import { rateLimit } from "@/lib/rate-limit";
import type { OfferLine } from "@/lib/types";

/** `redirect()` signals with a thrown value; error handling must not swallow it. */
function isFrameworkSignal(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("digest" in error)) return false;
  const digest = String((error as { digest?: unknown }).digest ?? "");
  return digest.startsWith("NEXT_REDIRECT") || digest === "NEXT_NOT_FOUND";
}

function withQuery(path: string, key: string, value: string): string {
  const target = safeNextPath(path, "/");
  const separator = target.includes("?") ? "&" : "?";
  return `${target}${separator}${key}=${encodeURIComponent(value)}`;
}

/**
 * Runs an action and turns an expected failure into a readable message on the
 * page that submitted it. Unexpected failures are logged and reported generically.
 */
async function action(event: string, returnTo: string, run: () => Promise<void>): Promise<void> {
  const startedAt = Date.now();
  try {
    await run();
    logger.info(event, { outcome: "ok", durationMs: Date.now() - startedAt });
  } catch (error) {
    if (isFrameworkSignal(error)) throw error;

    if (error instanceof AppError) {
      logger.warn(event, {
        outcome: error.code,
        durationMs: Date.now() - startedAt,
      });
      redirect(withQuery(returnTo, "error", error.message));
    }

    logger.error(event, {
      outcome: "unhandled",
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
    });
    redirect(withQuery(returnTo, "error", "Something went wrong. Please try again."));
  }
}

function requireId(value: FormDataEntryValue | null, label: string): string {
  const parsed = idSchema.safeParse(String(value ?? ""));
  if (!parsed.success) throw new ValidationError(`That ${label} is not valid.`);
  return parsed.data;
}

/**
 * The patient's only required action: hand over a photo of the prescription.
 *
 * The model call happens here, on the server, so credentials never reach the
 * browser. If Bedrock is unavailable the sample is used and the review screen
 * says so plainly — an honest fallback beats a silent one.
 */
export async function uploadPrescriptionAction(formData: FormData): Promise<void> {
  const actor = await requirePatient("/prescriptions/new");

  await action("prescription.upload", "/prescriptions/new", async () => {
    const limit = rateLimit(`upload:${actor.sub}`, 10, 10 * 60_000);
    if (!limit.ok) {
      throw new ValidationError(
        `You have uploaded several prescriptions in a row. Try again in ${Math.ceil(
          limit.retryAfterSeconds / 60,
        )} minutes.`,
      );
    }

    const file = formData.get("prescription");
    const useSample = formData.get("sample") === "1";

    let imageUrl = "";
    let extraction = SAMPLE_PRESCRIPTION;
    let mode: "bedrock" | "fixture" = "fixture";

    if (!useSample) {
      if (!(file instanceof File) || file.size === 0) {
        throw new ValidationError("Choose a photo of the prescription first.");
      }
      if (file.size > MAX_IMAGE_BYTES) {
        throw new ValidationError("That image is larger than 4 MB. Try a smaller photo.");
      }

      const bytes = Buffer.from(await file.arrayBuffer());
      const mediaType = sniffImageType(bytes);
      if (!mediaType) {
        throw new ValidationError(
          "That file is not a JPEG, PNG or WebP image. Photograph the prescription as one of those.",
        );
      }

      // The bytes go to S3: prescriptions are megabytes, and a DynamoDB item is
      // capped at 400 KB. The merchant preview then streams the same object back.
      const key = scanKey(extensionForType(mediaType));
      await putScan(key, bytes, mediaType);
      imageUrl = `/api/scans/${key}`;

      if (extractionMode() === "bedrock") {
        try {
          extraction = await extractWithBedrock({
            base64: bytes.toString("base64"),
            mediaType: mediaType as ImageInput["mediaType"],
          });
          mode = "bedrock";
        } catch (error) {
          logger.error("extraction.fallback", {
            actorId: actor.sub,
            error: error instanceof Error ? error.message : String(error),
          });
          extraction = SAMPLE_PRESCRIPTION;
          mode = "fixture";
        }
      }
    } else {
      // The sample needs a stand-in image so the merchant preview is not empty.
      imageUrl = "/sample-prescription.svg";
    }

    if (extraction.items.length === 0) {
      throw new ValidationError(
        "No medicines could be read from that image. Try a clearer, well-lit photo.",
      );
    }

    const prescription = await createPrescription({
      actor,
      imageUrl,
      extraction,
      extractionMode: mode,
    });

    logger.info("prescription.created", {
      actorId: actor.sub,
      prescriptionId: prescription.id,
      mode,
      itemCount: extraction.items.length,
    });

    redirect(`/prescriptions/${prescription.id}`);
  });
}

/** Patient corrects one extracted line. */
export async function confirmLineAction(formData: FormData): Promise<void> {
  const actor = await requirePatient("/orders");
  const prescriptionId = String(formData.get("prescriptionId") ?? "");
  const returnTo = `/prescriptions/${prescriptionId}`;

  await action("prescription.line.confirm", returnTo, async () => {
    const itemId = requireId(formData.get("itemId"), "line");
    requireId(formData.get("prescriptionId"), "prescription");
    const correction = correctionSchema.safeParse({
      name: String(formData.get("name") ?? "").trim(),
      strength: String(formData.get("strength") ?? "").trim() || null,
    });
    if (!correction.success) {
      throw new ValidationError("Check the medicine name and strength, then try again.");
    }

    await confirmItem(itemId, correction.data, actor);
    revalidatePath(`/prescriptions/${prescriptionId}`);
  });
}

/**
 * Broadcasts the confirmed prescription to online pharmacies and sends the
 * patient to the live offers screen.
 */
export async function broadcastAction(formData: FormData): Promise<void> {
  const actor = await requirePatient("/orders");
  const prescriptionId = String(formData.get("prescriptionId") ?? "");

  await action("prescription.broadcast", `/prescriptions/${prescriptionId}`, async () => {
    requireId(formData.get("prescriptionId"), "prescription");
    if ((await pendingItemCount(prescriptionId)) > 0) {
      throw new ValidationError("Confirm every flagged line before sending the request.");
    }

    const request = await createSourcingRequest({ prescriptionId, actor });
    logger.info("request.created", {
      actorId: actor.sub,
      prescriptionId,
      requestId: request.id,
    });
    redirect(`/requests/${request.id}`);
  });
}

/** Merchant answers a request, line by line. */
export async function submitOfferAction(formData: FormData): Promise<void> {
  const actor = await requirePharmacy();
  if (actor.role !== "pharmacy" || !actor.merchantSlug) {
    redirect("/forbidden");
  }

  const returnTo = `/pharmacy/${actor.merchantSlug}`;

  await action("offer.submit", returnTo, async () => {
    const requestId = requireId(formData.get("requestId"), "request");

    const itemIds = formData.getAll("itemId").map(String);
    if (itemIds.length === 0 || itemIds.length > 50) {
      throw new ValidationError("This request has no lines to answer.");
    }

    const lines: OfferLine[] = itemIds.map((itemId) => {
      const available = formData.get(`available:${itemId}`) === "on";
      const unitPriceNgn = parseNairaInput(String(formData.get(`price:${itemId}`) ?? ""));
      const line = offerLineSchema.safeParse({
        prescriptionItemId: itemId,
        available,
        quantity: parseQuantityInput(formData.get(`quantity:${itemId}`)),
        unitPriceNgn: available ? unitPriceNgn : null,
      });
      if (!line.success) {
        throw new ValidationError("Enter a price in naira for every medicine you can supply.");
      }
      return line.data;
    });

    const note = noteSchema.safeParse(String(formData.get("note") ?? "").trim() || null);

    await submitOffer({
      requestId,
      actor,
      lines,
      note: note.success ? note.data : null,
    });

    revalidatePath(returnTo);
    logger.info("offer.submitted", {
      actorId: actor.sub,
      merchantId: actor.merchantId,
      requestId,
      lineCount: lines.length,
    });
  });
}

/** Patient picks the store whose offer they want. */
export async function chooseOfferAction(formData: FormData): Promise<void> {
  const actor = await requirePatient("/orders");
  const returnTo = safeNextPath(String(formData.get("back") ?? "/orders"), "/orders");

  await action("order.create", returnTo, async () => {
    const offerId = requireId(formData.get("offerId"), "offer");
    const order = await createOrder({ offerId, actor });
    logger.info("order.created", {
      actorId: actor.sub,
      orderId: order.id,
      offerId,
    });
    redirect(`/orders/${order.id}`);
  });
}

/** Simulated payment. The provider seam is `paymentRef` on the order. */
export async function payOrderAction(formData: FormData): Promise<void> {
  const actor = await requirePatient("/orders");
  const orderId = String(formData.get("orderId") ?? "");

  await action("order.pay", `/orders/${orderId}`, async () => {
    const parsedOrderId = requireId(formData.get("orderId"), "order");
    const order = await payOrder(parsedOrderId, actor);
    logger.info("order.paid", {
      actorId: actor.sub,
      orderId,
      paymentRef: order?.paymentRef ?? null,
    });
    revalidatePath(`/orders/${orderId}`);
  });
}

/** Pharmacy or rider moves the order to its next state. */
export async function advanceOrderAction(formData: FormData): Promise<void> {
  const actor = await requireActor(["pharmacy", "rider"], "/orders");
  const back = safeNextPath(String(formData.get("back") ?? "/orders"), "/orders");

  await action("order.advance", back, async () => {
    const orderId = requireId(formData.get("orderId"), "order");
    await advanceOrder(orderId, actor);
    revalidatePath(back);
    revalidatePath(`/orders/${orderId}`);
  });
}

/** Merchant flips themselves online or offline. */
export async function toggleOnlineAction(formData: FormData): Promise<void> {
  const actor = await requirePharmacy();
  const slug = merchantSlugSchema.safeParse(String(formData.get("merchantSlug") ?? ""));
  if (!slug.success) redirect("/forbidden");

  const returnTo = `/pharmacy/${slug.data}`;

  await action("merchant.toggle_online", returnTo, async () => {
    const merchant = await merchantBySlug(slug.data);
    if (!merchant) throw new ValidationError("That pharmacy does not exist.");
    if (actor.role !== "admin" && actor.merchantId !== merchant.id) {
      throw new ForbiddenError("You can only change your own store.");
    }

    await setMerchantOnline(merchant.id, !merchant.online, actor);
    revalidatePath(returnTo);
    revalidatePath("/pharmacy");
  });
}

/** Rider claims a packed order. */
export async function claimDeliveryAction(formData: FormData): Promise<void> {
  const actor = await requireRider("/courier");

  await action("delivery.claim", "/courier", async () => {
    const orderId = requireId(formData.get("orderId"), "order");
    await claimDelivery(orderId, actor);
    revalidatePath("/courier");
  });
}
