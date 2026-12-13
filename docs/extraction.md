# Prescription extraction contract

The extraction step is the only place a model touches clinical data, so its contract is fixed
here and every downstream screen is built against it.

## Input

A single image or PDF page of a prescription, uploaded by the patient.

## Output (validated, never trusted raw)

```json
{
  "patient": { "name": "string | null", "age": "string | null", "sex": "string | null" },
  "prescriber": { "name": "string | null", "clinic": "string | null", "date": "YYYY-MM-DD | null" },
  "items": [
    {
      "raw_text": "as written on the page",
      "name": "generic or brand name",
      "strength": "500 mg | null",
      "form": "tablet | capsule | syrup | injection | cream | drops | inhaler | sachet | null",
      "quantity": 21,
      "dosage": "1 tablet three times daily for 7 days",
      "confidence": 0.0
    }
  ],
  "unreadable": ["lines the model could not resolve"],
  "notes": "anything clinically odd the patient should confirm"
}
```

## Rules the model is given

- Transcribe `raw_text` exactly, including abbreviations such as `tab`, `t.d.s`, `x 7/7`.
- Never invent a quantity. If it is not stated, return `null` and lower `confidence`.
- Set `confidence` below 0.6 when handwriting, units or strength are ambiguous.
- Do not translate brand names into generics silently; keep the written name in `raw_text`.
- Return JSON only, with no prose around it.

## Validation in code

1. Parse as JSON; on failure, retry once with the schema restated, then surface the raw text to
   the patient.
2. Drop items with an empty `name`; keep them in `unreadable` instead.
3. Clamp `confidence` to `0..1`.
4. Match each item against `data/seed-catalogue.json` by normalised name, strength and form.
   A match fills `drug_id`; no match leaves it `null` and marks the line for manual choice.
5. Anything with `confidence < 0.6` or `drug_id === null` is highlighted on the review screen
   and cannot be broadcast until the patient confirms or edits it.

## Why the merchant still sees the image

Extraction is a convenience, not an authority. Every request shows the original scan next to
the extracted lines, so the pharmacist dispenses against the prescription, not the model.
