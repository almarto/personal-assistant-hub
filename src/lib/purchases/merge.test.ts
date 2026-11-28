import { describe, expect, it } from "vitest";

import { mergeExtraction } from "./merge";
import type { ExtractedItem, ExtractedPurchase, PurchaseFields } from "./types";

const emptyFields: PurchaseFields = {
  purchasedOn: null,
  totalAmount: null,
  taxAmount: null,
  currency: "EUR",
  paymentMethod: null,
  returnDays: null,
  warrantyMonths: 36,
};

const drill: ExtractedItem = {
  description: "Taladro percutor",
  brand: "Bosch",
  model: "PSB 1800 LI-2",
  reference: null,
  quantity: 1,
  unitPrice: 89.95,
  lineTotal: 89.95,
  warrantyMonths: null,
};

function extracted(overrides: Partial<ExtractedPurchase> = {}): ExtractedPurchase {
  return {
    store: { name: "Bauhaus", taxId: null, address: null, sector: null },
    documentKind: "invoice",
    purchasedOn: "2026-11-15",
    currency: "EUR",
    total: 63.45,
    tax: 11.01,
    paymentMethod: "VISA 4821",
    returnPolicyDays: null,
    warrantyMonths: null,
    items: [drill],
    confidenceNotes: [],
    ...overrides,
  };
}

describe("mergeExtraction", () => {
  it("fills every empty field from the document", () => {
    const result = mergeExtraction(emptyFields, 0, extracted({ returnPolicyDays: 100 }));
    expect(result.fill).toEqual({
      purchasedOn: "2026-11-15",
      totalAmount: 63.45,
      taxAmount: 11.01,
      paymentMethod: "VISA 4821",
      returnDays: 100,
    });
    expect(result.differences).toEqual([]);
  });

  it("reports a different non-empty value as a difference instead of filling it", () => {
    const current: PurchaseFields = { ...emptyFields, purchasedOn: "2026-11-14", paymentMethod: "Tarjeta" };
    const result = mergeExtraction(current, 4, extracted());
    expect(result.fill.purchasedOn).toBeUndefined();
    expect(result.fill.paymentMethod).toBeUndefined();
    expect(result.differences).toEqual([
      { field: "purchasedOn", current: "2026-11-14", extracted: "2026-11-15" },
      { field: "paymentMethod", current: "Tarjeta", extracted: "VISA 4821" },
    ]);
  });

  it("produces nothing for equal values or values the document lacks", () => {
    const current: PurchaseFields = { ...emptyFields, totalAmount: 63.45, purchasedOn: "2026-11-15" };
    const result = mergeExtraction(current, 1, extracted({ tax: null, paymentMethod: null }));
    expect(result.fill).toEqual({});
    expect(result.differences).toEqual([]);
  });

  it("inserts extracted items when the purchase has none", () => {
    const result = mergeExtraction(emptyFields, 0, extracted());
    expect(result.itemsToInsert).toEqual([drill]);
    expect(result.itemSuggestions).toEqual([]);
  });

  it("only suggests extracted items when the purchase already has items", () => {
    const result = mergeExtraction(emptyFields, 4, extracted());
    expect(result.itemsToInsert).toEqual([]);
    expect(result.itemSuggestions).toEqual([drill]);
  });

  it("fills the warranty only while it is still the legal default", () => {
    expect(mergeExtraction(emptyFields, 0, extracted({ warrantyMonths: 60 })).fill.warrantyMonths).toBe(60);

    const customized = mergeExtraction({ ...emptyFields, warrantyMonths: 24 }, 0, extracted({ warrantyMonths: 60 }));
    expect(customized.fill.warrantyMonths).toBeUndefined();
    expect(customized.differences).toEqual([{ field: "warrantyMonths", current: 24, extracted: 60 }]);
  });

  it("never auto-fills the currency, only reports a different one", () => {
    const result = mergeExtraction(emptyFields, 0, extracted({ currency: "USD" }));
    expect(result.fill.currency).toBeUndefined();
    expect(result.differences).toEqual([{ field: "currency", current: "EUR", extracted: "USD" }]);
  });

  it("keeps 0 return days (no returns) as a set value", () => {
    const result = mergeExtraction({ ...emptyFields, returnDays: 0 }, 0, extracted({ returnPolicyDays: 30 }));
    expect(result.fill.returnDays).toBeUndefined();
    expect(result.differences).toEqual([{ field: "returnDays", current: 0, extracted: 30 }]);
  });
});
