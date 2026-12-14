import type { DrugForm } from "./types";
import type { ExtractionInput } from "./store";
import { signedJsonPost } from "./aws/sigv4";

/**
 * Prescription extraction.
 *
 * One image in, a validated list of lines out. The model is treated as an
 * unreliable narrator: everything it returns is parsed, clamped, and checked
 * against the catalogue before a patient or pharmacist ever sees it.
 */

export const EXTRACTION_REGION = process.env.MEDDELIBA_AWS_REGION ?? "eu-north-1";

/**
 * Haiku 4.5 is the default: image input, fast, and the cheapest vision model
 * available in eu-north-1. Override with MEDDELIBA_BEDROCK_MODEL.
 */
export const EXTRACTION_MODEL =
  process.env.MEDDELIBA_BEDROCK_MODEL ?? "eu.anthropic.claude-haiku-4-5-20251001-v1:0";

export interface ImageInput {
  /** Base64 payload, no data-url prefix. */
  base64: string;
  mediaType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
}

const SYSTEM_PROMPT = `You read photographed prescriptions written by Nigerian doctors and pharmacists.

Return JSON only, with this exact shape and no prose around it:

{
  "patient": { "name": string|null, "age": string|null, "sex": string|null },
  "prescriber": { "name": string|null, "clinic": string|null, "date": "YYYY-MM-DD"|null },
  "items": [
    {
      "raw_text": string,
      "name": string,
      "strength": string|null,
      "form": "tablet"|"capsule"|"syrup"|"injection"|"cream"|"drops"|"inhaler"|"sachet"|null,
      "quantity": number|null,
      "dosage": string|null,
      "confidence": number
    }
  ],
  "unreadable": string[],
  "notes": string|null
}

Rules:
- Transcribe raw_text exactly as written, keeping abbreviations such as "Tab", "t.d.s", "x 7/7".
- Keep the written drug name in name. Do not silently translate a brand to a generic.
- Never invent a quantity or strength. Use null and lower confidence instead.
- Set confidence below 0.6 when handwriting, units, or strength are ambiguous.
- List anything illegible in unreadable rather than guessing.
- notes is for clinically relevant oddities the patient should confirm (unusual dose, allergy warning, drug interaction).`;

interface RawItem {
  raw_text?: unknown;
  name?: unknown;
  strength?: unknown;
  form?: unknown;
  quantity?: unknown;
  dosage?: unknown;
  confidence?: unknown;
}

interface RawExtraction {
  patient?: { name?: unknown };
  prescriber?: { name?: unknown; clinic?: unknown; date?: unknown };
  items?: RawItem[];
  unreadable?: unknown;
  notes?: unknown;
}

const FORMS: ReadonlySet<string> = new Set<DrugForm>([
  "tablet",
  "capsule",
  "syrup",
  "injection",
  "cream",
  "drops",
  "inhaler",
  "sachet",
]);

function asString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asForm(value: unknown): DrugForm | null {
  const s = asString(value)?.toLowerCase();
  return s && FORMS.has(s) ? (s as DrugForm) : null;
}

function asQuantity(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

function asConfidence(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0.5;
  return Math.min(1, Math.max(0, n));
}

/** Strips code fences and any leading prose a model may wrap JSON in. */
function parseJsonLoosely(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Model response contained no JSON object");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

/** Turns whatever the model said into the shape the rest of the app trusts. */
export function validateExtraction(raw: unknown): ExtractionInput {
  const data = (raw ?? {}) as RawExtraction;
  const items = Array.isArray(data.items) ? data.items : [];

  const validated = items
    .map((item) => ({
      rawText: asString(item.raw_text) ?? asString(item.name) ?? "",
      name: asString(item.name) ?? "",
      strength: asString(item.strength),
      form: asForm(item.form),
      quantity: asQuantity(item.quantity),
      dosage: asString(item.dosage),
      confidence: asConfidence(item.confidence),
    }))
    .filter((item) => item.name.length > 0 && item.rawText.length > 0);

  const unreadable = Array.isArray(data.unreadable)
    ? data.unreadable.map(asString).filter((s): s is string => s !== null)
    : [];

  return {
    prescriberName: asString(data.prescriber?.name),
    prescriberClinic: asString(data.prescriber?.clinic),
    prescribedOn: asString(data.prescriber?.date),
    unreadable,
    notes: asString(data.notes),
    items: validated,
  };
}

/* -------------------------------------------------------------------------- */
/* Bedrock                                                                     */
/* -------------------------------------------------------------------------- */

interface ConverseResponse {
  output?: {
    message?: {
      content?: Array<{ text?: string }>;
    };
  };
}

/**
 * Calls Bedrock's Converse API with the image and returns validated lines.
 *
 * Throws on any transport or access error so the caller can decide whether to
 * fall back to the fixture. Silently returning invented data would be worse
 * than failing loudly.
 */
export async function extractWithBedrock(image: ImageInput): Promise<ExtractionInput> {
  // Raw model id: the signer encodes the path for the canonical request, and a
  // colon is legal on the wire. Pre-encoding it here double-encodes the signature.
  const path = `/model/${EXTRACTION_MODEL}/converse`;
  const url = `https://bedrock-runtime.${EXTRACTION_REGION}.amazonaws.com${path}`;

  const payload = {
    messages: [
      {
        role: "user",
        content: [
          {
            image: {
              format: image.mediaType.split("/")[1],
              source: { bytes: image.base64 },
            },
          },
          { text: "Extract every prescribed medicine from this prescription." },
        ],
      },
    ],
    system: [{ text: SYSTEM_PROMPT }],
    inferenceConfig: { maxTokens: 2048, temperature: 0 },
  };

  const response = (await signedJsonPost({
    service: "bedrock",
    region: EXTRACTION_REGION,
    url,
    path,
    payload,
  })) as ConverseResponse;

  const text = response.output?.message?.content?.find((c) => c.text)?.text;
  if (!text) throw new Error("Bedrock returned an empty completion");

  return validateExtraction(parseJsonLoosely(text));
}

/** True when the app is configured to regenerate the sample rather than call AI. */
export function extractionMode(): "bedrock" | "fixture" {
  return process.env.MEDDELIBA_EXTRACTION === "fixture" ? "fixture" : "bedrock";
}

/**
 * A representative Nigerian prescription: four medicines, one of them written
 * in shorthand, and one line the model cannot be expected to read. Used as the
 * demo fixture and as the fallback when Bedrock is unreachable.
 */
export const SAMPLE_PRESCRIPTION: ExtractionInput = {
  prescriberName: "Dr. A. Okafor",
  prescriberClinic: "Lagos University Teaching Hospital, Idi-Araba",
  prescribedOn: "2026-12-10",
  notes:
    "Dose of Amoxicillin is higher than the usual adult dose; the pharmacist should confirm with the prescriber.",
  unreadable: ["One line at the bottom, written in a different ink"],
  items: [
    {
      rawText: "Tab Augmentin 625mg 1 tab b.d x 7/7",
      name: "Augmentin",
      strength: "625 mg",
      form: "tablet",
      quantity: 14,
      dosage: "1 tablet twice daily for 7 days",
      confidence: 0.94,
    },
    {
      rawText: "Cap Amoxicillin 500mg 1 cap t.d.s x 5/7",
      name: "Amoxicillin",
      strength: "500 mg",
      form: "capsule",
      quantity: 15,
      dosage: "1 capsule three times daily for 5 days",
      confidence: 0.89,
    },
    {
      rawText: "Tab Panadol 500mg prn for pain",
      name: "Panadol",
      strength: "500 mg",
      form: "tablet",
      quantity: 10,
      dosage: "1 tablet up to three times daily as needed",
      confidence: 0.82,
    },
    {
      rawText: "Syr Vit C 100mg/5ml 5ml daily",
      name: "Vitamin C",
      strength: "100 mg/5 ml",
      form: "syrup",
      quantity: 1,
      dosage: "5 ml once daily",
      confidence: 0.47,
    },
  ],
};
