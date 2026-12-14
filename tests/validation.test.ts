import { describe, expect, it } from "vitest";
import { offerLineSchema, parseNairaInput, quantitySchema } from "@/lib/validation";

describe("naira parsing", () => {
  it("accepts the formats a pharmacist actually types", () => {
    expect(parseNairaInput("12500")).toBe(12_500);
    expect(parseNairaInput("₦ 12,500")).toBe(12_500);
    expect(parseNairaInput(" 12500.40 ")).toBe(12_500);
    expect(parseNairaInput("0.5")).toBe(1);
  });

  it("rejects empty, negative and non-numeric input", () => {
    expect(parseNairaInput("")).toBeNull();
    expect(parseNairaInput(null)).toBeNull();
    expect(parseNairaInput("-100")).toBeNull();
    expect(parseNairaInput("12,50o")).toBeNull();
    expect(parseNairaInput("1e6")).toBeNull();
  });

  it("rejects a slipped decimal point above the ceiling", () => {
    expect(parseNairaInput("999999999999")).toBeNull();
  });
});

describe("offer line contract", () => {
  it("requires a price for a line the store says it has", () => {
    const parsed = offerLineSchema.safeParse({
      prescriptionItemId: "itm_abcd1234",
      available: true,
      quantity: 2,
      unitPriceNgn: null,
    });
    expect(parsed.success).toBe(false);
  });

  it("accepts an unavailable line without a price", () => {
    const parsed = offerLineSchema.safeParse({
      prescriptionItemId: "itm_abcd1234",
      available: false,
      quantity: 1,
      unitPriceNgn: null,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects a malformed item id", () => {
    const parsed = offerLineSchema.safeParse({
      prescriptionItemId: "../../etc/passwd",
      available: true,
      quantity: 1,
      unitPriceNgn: 500,
    });
    expect(parsed.success).toBe(false);
  });

  it("bounds quantities", () => {
    expect(quantitySchema.safeParse(0).success).toBe(false);
    expect(quantitySchema.safeParse(101).success).toBe(false);
    expect(quantitySchema.safeParse(3).success).toBe(true);
  });
});
