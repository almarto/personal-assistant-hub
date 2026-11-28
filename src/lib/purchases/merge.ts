import type { ExtractedItem, ExtractedPurchase, PurchaseFields } from "./types";
import { DEFAULT_WARRANTY_MONTHS } from "./types";

export interface FieldDifference {
  field: keyof PurchaseFields;
  current: string | number;
  extracted: string | number;
}

export interface MergeResult {
  /** Empty fields the document can fill without asking. */
  fill: Partial<PurchaseFields>;
  /** Fields where the document disagrees with a value already set; the user decides. */
  differences: FieldDifference[];
  /** Items to insert because the purchase has none yet. */
  itemsToInsert: ExtractedItem[];
  /** Items offered to the user because the purchase already has items. */
  itemSuggestions: ExtractedItem[];
}

type FieldValue = string | number | null;

/** How each purchase field is compared with what the document says. */
const FIELD_RULES: {
  field: keyof PurchaseFields;
  extracted: (data: ExtractedPurchase) => FieldValue;
  /** Whether the current value counts as "not set yet" and may be filled. */
  isUnset: (value: FieldValue) => boolean;
}[] = [
  { field: "purchasedOn", extracted: (d) => d.purchasedOn, isUnset: (v) => v === null },
  { field: "totalAmount", extracted: (d) => d.total, isUnset: (v) => v === null },
  { field: "taxAmount", extracted: (d) => d.tax, isUnset: (v) => v === null },
  // Currency is never auto-filled: a purchase always has one (EUR by default).
  { field: "currency", extracted: (d) => d.currency, isUnset: () => false },
  { field: "paymentMethod", extracted: (d) => d.paymentMethod, isUnset: (v) => v === null },
  // 0 means "no returns" and is a deliberate value, so only null is unset.
  { field: "returnDays", extracted: (d) => d.returnPolicyDays, isUnset: (v) => v === null },
  // The legal default is replaceable; any other value was chosen by the user.
  { field: "warrantyMonths", extracted: (d) => d.warrantyMonths, isUnset: (v) => v === DEFAULT_WARRANTY_MONTHS },
];

/**
 * Combines a newly read document with a purchase's current values without ever
 * overwriting a value the user has already set.
 */
export function mergeExtraction(
  current: PurchaseFields,
  existingItemCount: number,
  extracted: ExtractedPurchase
): MergeResult {
  const fill: Partial<Record<keyof PurchaseFields, string | number>> = {};
  const differences: FieldDifference[] = [];

  for (const rule of FIELD_RULES) {
    const extractedValue = rule.extracted(extracted);
    const currentValue = current[rule.field];
    if (extractedValue === null || extractedValue === currentValue) continue;

    if (rule.isUnset(currentValue)) {
      fill[rule.field] = extractedValue;
    } else if (currentValue !== null) {
      differences.push({ field: rule.field, current: currentValue, extracted: extractedValue });
    }
  }

  const hasItems = existingItemCount > 0;
  return {
    fill: fill as Partial<PurchaseFields>,
    differences,
    itemsToInsert: hasItems ? [] : extracted.items,
    itemSuggestions: hasItems ? extracted.items : [],
  };
}
