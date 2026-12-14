import { z } from "zod";

/**
 * Input contracts at the trust boundary.
 *
 * Form data arrives as strings and is untrusted. Parsing it here (not in the
 * component, not in the database) means an invalid price can never reach the
 * offer, and a malformed id can never become a DynamoDB key.
 */

export const idSchema = z.string().regex(/^[a-z]{2,4}_[a-z0-9]{4,40}$/, "not a valid identifier");

export const merchantSlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "not a valid merchant slug")
  .max(64);

export const nameSchema = z.string().trim().min(2).max(120);

export const strengthSchema = z.string().trim().max(40).nullable();

export const quantitySchema = z.number().int().min(1).max(100);

/** Naira, whole units, with a ceiling that catches a slipped decimal point. */
export const priceNgnSchema = z.number().int().min(1).max(10_000_000);

export const noteSchema = z.string().trim().max(500).nullable();

export const offerLineSchema = z
  .object({
    prescriptionItemId: idSchema,
    available: z.boolean(),
    quantity: quantitySchema,
    unitPriceNgn: priceNgnSchema.nullable(),
  })
  .refine((line) => !line.available || line.unitPriceNgn !== null, {
    message: "An available line needs a price.",
    path: ["unitPriceNgn"],
  });

export const offerInputSchema = z.object({
  requestId: idSchema,
  lines: z.array(offerLineSchema).min(1).max(50),
  note: noteSchema,
});

export const correctionSchema = z.object({
  name: nameSchema,
  strength: strengthSchema,
});

export const accessCodeSchema = z.string().min(1).max(200);

/** Accepts "₦ 12,500", "12500" and "12500.40"; returns whole naira or null. */
export function parseNairaInput(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₦,\s]/g, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;

  const parsed = priceNgnSchema.safeParse(Math.round(Number(cleaned)));
  return parsed.success ? parsed.data : null;
}

export function parseQuantityInput(raw: FormDataEntryValue | null): number {
  const parsed = quantitySchema.safeParse(Number(raw ?? 0));
  return parsed.success ? parsed.data : 1;
}
