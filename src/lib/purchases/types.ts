export const PURCHASE_STATUS = {
  EXTRACTING: "extracting",
  NEEDS_REVIEW: "needs_review",
  EXTRACTION_FAILED: "extraction_failed",
  CONFIRMED: "confirmed",
} as const;
export type PurchaseStatus = (typeof PURCHASE_STATUS)[keyof typeof PURCHASE_STATUS];

export const DOCUMENT_KIND = {
  TICKET: "ticket",
  INVOICE: "invoice",
  OTHER: "other",
} as const;
export type DocumentKind = (typeof DOCUMENT_KIND)[keyof typeof DOCUMENT_KIND];

export const ASSET_KIND = {
  VEHICLE: "vehicle",
  HOME: "home",
  OTHER: "other",
} as const;
export type AssetKind = (typeof ASSET_KIND)[keyof typeof ASSET_KIND];

export const READING_UNIT = {
  KM: "km",
  HOURS: "hours",
} as const;
export type ReadingUnit = (typeof READING_UNIT)[keyof typeof READING_UNIT];

export const DEFAULT_RETURN_DAYS = 30;
export const DEFAULT_WARRANTY_MONTHS = 36;

/** One line read from a document by the extractor. Every field may be missing. */
export interface ExtractedItem {
  description: string;
  brand: string | null;
  model: string | null;
  reference: string | null;
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number | null;
  warrantyMonths: number | null;
}

/** Provider-agnostic result of reading a ticket or invoice. `null` = not found. */
export interface ExtractedPurchase {
  store: {
    name: string | null;
    taxId: string | null;
    address: string | null;
    sector: string | null;
  };
  documentKind: DocumentKind | null;
  /** YYYY-MM-DD */
  purchasedOn: string | null;
  currency: string | null;
  total: number | null;
  tax: number | null;
  paymentMethod: string | null;
  returnPolicyDays: number | null;
  warrantyMonths: number | null;
  items: ExtractedItem[];
  confidenceNotes: string[];
}

/** The editable, purchase-level fields a document can fill. */
export interface PurchaseFields {
  /** YYYY-MM-DD */
  purchasedOn: string | null;
  totalAmount: number | null;
  taxAmount: number | null;
  currency: string;
  paymentMethod: string | null;
  /** 0 = no returns; null = not set yet */
  returnDays: number | null;
  /** 0 = no warranty */
  warrantyMonths: number;
}

export interface Store {
  id: string;
  userId: string;
  name: string;
  normalizedName: string;
  taxId: string | null;
  sector: string | null;
  defaultReturnDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface Asset {
  id: string;
  userId: string;
  name: string;
  kind: AssetKind;
  readingUnit: ReadingUnit | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssetReading {
  id: string;
  assetId: string;
  value: number;
  /** YYYY-MM-DD */
  readOn: string;
  purchaseItemId: string | null;
  note: string | null;
  createdAt: string;
}

export interface Purchase extends PurchaseFields {
  id: string;
  userId: string;
  status: PurchaseStatus;
  storeId: string | null;
  notes: string | null;
  extractionStartedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseItem {
  id: string;
  purchaseId: string;
  position: number;
  description: string;
  brand: string | null;
  model: string | null;
  reference: string | null;
  quantity: number;
  unitPrice: number | null;
  lineTotal: number | null;
  assetId: string | null;
  /** null = inherit from the purchase; 0 = no returns */
  returnDaysOverride: number | null;
  /** null = inherit from the purchase; 0 = no warranty */
  warrantyMonthsOverride: number | null;
  notes: string | null;
}

export interface PurchaseDocument {
  id: string;
  purchaseId: string;
  kind: DocumentKind;
  storageKey: string;
  contentType: string;
  sizeBytes: number;
  originalFilename: string;
  extractionStatus: "pending" | "done" | "failed";
  extractionError: string | null;
  extractedData: ExtractedPurchase | null;
  mergeReviewedAt: string | null;
  uploadedAt: string;
}
