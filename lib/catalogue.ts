import catalogueJson from "@/data/seed-catalogue.json";
import type { Drug, DrugForm } from "./types";

/**
 * The catalogue is a vocabulary, not an inventory. It exists so an extracted
 * line like "Tab Augmentin 625mg" can be tied to one canonical entry
 * ("Amoxicillin/Clavulanate 625 mg tablet") and therefore compared across
 * stores. Nothing here says a store has stock.
 */
export const CATALOGUE: Drug[] = catalogueJson.drugs as Drug[];

const BY_ID = new Map(CATALOGUE.map((d) => [d.id, d]));

export function drugById(id: string | null): Drug | null {
  if (!id) return null;
  return BY_ID.get(id) ?? null;
}

/* -------------------------------------------------------------------------- */
/* Normalisation                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Brand names pharmacists and prescribers actually write, mapped to the generic
 * entries in the catalogue. Nigeria uses both, often in the same prescription.
 */
const BRAND_ALIASES: Record<string, string> = {
  panadol: "paracetamol",
  paracetamol: "paracetamol",
  acetaminophen: "paracetamol",
  tylenol: "paracetamol",
  brufen: "ibuprofen",
  advil: "ibuprofen",
  voltaren: "diclofenac",
  cataflam: "diclofenac",
  amoxil: "amoxicillin",
  augmentin: "amoxicillin clavulanate",
  clavulin: "amoxicillin clavulanate",
  zithromax: "azithromycin",
  cipro: "ciprofloxacin",
  flagyl: "metronidazole",
  vibramycin: "doxycycline",
  coartem: "artemether lumefantrine",
  lonart: "artemether lumefantrine",
  glucophage: "metformin",
  daonil: "glibenclamide",
  norvasc: "amlodipine",
  zestril: "lisinopril",
  cozaar: "losartan",
  lipitor: "atorvastatin",
  losec: "omeprazole",
  zantac: "ranitidine",
  ventolin: "salbutamol",
  piriton: "chlorpheniramine",
  zyrtec: "cetirizine",
  claritin: "loratadine",
  rocephin: "ceftriaxone",
  canesten: "clotrimazole",
  hydrocortisone: "hydrocortisone",
};

/** Dosage-form words, so "tab" stops being a name token and becomes a form. */
const FORM_WORDS: Record<string, DrugForm> = {
  tab: "tablet",
  tabs: "tablet",
  tablet: "tablet",
  tablets: "tablet",
  cap: "capsule",
  caps: "capsule",
  capsule: "capsule",
  capsules: "capsule",
  syr: "syrup",
  syrup: "syrup",
  susp: "syrup",
  suspension: "syrup",
  inj: "injection",
  injection: "injection",
  amp: "injection",
  vial: "injection",
  cream: "cream",
  oint: "cream",
  ointment: "cream",
  drops: "drops",
  drop: "drops",
  "eye drops": "drops",
  inh: "inhaler",
  inhaler: "inhaler",
  sachet: "sachet",
  sachets: "sachet",
};

function words(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9%./]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

export interface ParsedLine {
  /** Normalised generic name tokens, used for comparison. */
  nameTokens: string[];
  form: DrugForm | null;
  strength: string | null;
}

/**
 * Turns a written line into the comparison shape. `Tab Amoxil 500mg` and
 * `Amoxicillin capsule 500 mg` should both land on the same parsed line.
 */
export function parseWrittenLine(line: {
  name: string;
  strength?: string | null;
  form?: DrugForm | null;
}): ParsedLine {
  let form: DrugForm | null = line.form ?? null;
  const nameTokens: string[] = [];

  for (const w of words(line.name)) {
    const asForm = FORM_WORDS[w];
    if (asForm) {
      form = form ?? asForm;
      continue;
    }
    nameTokens.push(w);
  }

  // Brand alias resolution works on the joined generic tokens.
  const joined = nameTokens.join(" ");
  const aliased = BRAND_ALIASES[joined];
  const resolved = aliased ? aliased.split(" ") : nameTokens;

  return {
    nameTokens: resolved,
    form,
    strength: normaliseStrength(line.strength ?? null),
  };
}

/** "500mg" | "0.5 g" | "500 MG" all become "500 mg". */
export function normaliseStrength(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .toLowerCase()
    .replace(/µg|mcg/g, "ug")
    .replace(/\s+/g, "");
  const m = cleaned.match(/^([\d.]+)(mg|g|ug|ml|iu|%)$/);
  if (!m) return cleaned || null;
  const [, numRaw, unitRaw] = m;
  const num = Number(numRaw);
  if (!Number.isFinite(num)) return cleaned;
  if (unitRaw === "g") return `${trimNumber(num * 1000)} mg`;
  if (unitRaw === "ug") return `${trimNumber(num / 1000)} mg`;
  if (unitRaw === "ml") return `${trimNumber(num)} ml`;
  return `${trimNumber(num)} ${unitRaw}`;
}

function trimNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(3)));
}

/* -------------------------------------------------------------------------- */
/* Matching                                                                    */
/* -------------------------------------------------------------------------- */

export interface MatchResult {
  drug: Drug | null;
  /** 0..1 comparison score; below 0.6 the line is left for a human. */
  score: number;
}

function tokenScore(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  let hits = 0;
  for (const token of a) if (setB.has(token)) hits += 1;
  // Penalise length mismatch: "amoxicillin" should not match
  // "amoxicillin clavulanate" as strongly as an exact match.
  const coverage = hits / Math.max(a.length, b.length);
  return coverage;
}

/**
 * Best catalogue entry for a written line, or `null` when nothing is close
 * enough. Strength and form are tie-breakers, never the sole reason for a
 * match: a prescription that omits the strength is still a valid line.
 */
export function matchDrug(line: {
  name: string;
  strength?: string | null;
  form?: DrugForm | null;
}): MatchResult {
  const parsed = parseWrittenLine(line);
  if (parsed.nameTokens.length === 0) return { drug: null, score: 0 };

  const strength = parsed.strength;
  let best: MatchResult = { drug: null, score: 0 };

  for (const drug of CATALOGUE) {
    const drugTokens = words(drug.name);
    const nameScore = tokenScore(parsed.nameTokens, drugTokens);
    if (nameScore < 0.5) continue;

    let score = nameScore;

    // A strength that disagrees is a strong signal of the wrong entry.
    const drugStrength = normaliseStrength(drug.strength);
    if (strength && drugStrength) {
      if (strength === drugStrength) score += 0.25;
      else score -= 0.35;
    }

    if (parsed.form && parsed.form === drug.form) score += 0.15;
    else if (parsed.form && parsed.form !== drug.form) score -= 0.1;

    if (score > best.score) best = { drug, score: Math.min(1, score) };
  }

  if (best.score < 0.55) return { drug: null, score: best.score };
  return best;
}

/** Lines below this confidence are highlighted for the patient to confirm. */
export const CONFIDENCE_THRESHOLD = 0.6;
