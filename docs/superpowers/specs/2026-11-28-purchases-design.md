# Purchases ("Compras y Garantías") — Design Spec

Date: 2026-11-28
Status: Approved
Branch: `feat/purchases-app`

## Intent

A new hub app to keep the paperwork of what the user buys and maintains — tickets, invoices, warranties, return windows — with as little typing as possible.

Typical cases, in the user's words:

- "Upload the invoice of the car tires, the front ones I changed last Thursday" → the app extracts the store, items, brand/model, prices; the user adds what no document knows (the car's km at the change).
- "I buy something at Bauhaus, upload the ticket, later I get the invoice and attach it to the same purchase" → one purchase, several documents, added at different times.
- Return windows and warranties are tracked per purchase, defaulted to what applies (store policy, Spanish law) and overridable per item.

**Why:** today this lives in drawers and email. The data captured now is what makes the *next* iterations possible: search by item or store, spending charts per store/sector/asset, "how many km did this pair of tires last" (to decide whether expensive tires pay off), and alerts before a return or warranty period ends. The MVP's job is to **capture correct, structured data**; analysis comes later.

**Who:** the user only (personal data, owner-scoped). Sharing with their wife is a later iteration.

## Goals (MVP)

1. Upload a ticket or invoice — phone photo (camera opens directly on mobile) or PDF.
2. Extract everything available with an AI model; the user **always reviews** before data is confirmed.
3. Attach more documents to an existing purchase later (ticket now, invoice next week).
4. Return deadline and warranty per purchase with sensible defaults; overridable per item.
5. Assets (Car – Golf, Motorbike, Kitchen…) that items link to, with a reading history (km) so later iterations can compute tire lifetimes.
6. See every purchase, its documents, items and how many days are left on each deadline.

## Non-goals (MVP — each becomes its own issue)

- Search (by item, store, model).
- Charts (spend per store / sector / asset / month).
- Tire (or any item) lifetime comparison by km.
- Alerts / email reminders before return or warranty end.
- Sharing with another user / household.
- Duplicate-purchase detection, multi-currency conversion, bank-movement matching with the Finances app.

## Anti-goals (failure even if it "works")

- **Silently saving wrong data.** Nothing extracted becomes confirmed without the user seeing it; a second document never overwrites reviewed values silently.
- **Losing a document.** Once uploaded, a file is kept even if extraction fails.
- **Invoices reachable by public URL.** Invoices carry name, address and tax ID.
- **Provider lock-in.** AI and storage are behind interfaces we own (standing rule: every third-party provider is wrapped).

## Decisions made with the user

| Topic | Decision |
|---|---|
| App name | Route `purchases`; launcher "Compras y Garantías" (es) / "Purchases & Warranties" (en); issues titled `Purchases: …` with label `purchases` |
| Core model | **Purchase** (store, date, documents, items) + **Asset** (what an item is for) with readings. MVP — iterate later |
| Extraction | Claude **Sonnet 5.5** via the official `@anthropic-ai/sdk`, wrapped behind an in-house `DocumentExtractor` interface |
| Flow | **Draft-first, background extraction** (approach B below) |
| Return policy | Per **purchase**, defaulted from the **store** (most stores 30 days; Bauhaus / Leroy Merlin 100). Overridable per item |
| Warranty | Per **purchase**, defaulted to the legal **3 years** (new goods, Spain). Overridable per item (extended warranties) |
| Access | Owner-scoped data; new app role `purchases` (admin sees all apps, others via role) |

## Approaches considered (upload → extract → review)

- **A. Extract while you wait** — upload, server calls the model (10–30 s spinner), review form, nothing saved until Save. Least code; but closing the tab loses the extraction (and its cost), one ticket at a time.
- **B. Draft first, extract in background — CHOSEN.** Upload immediately creates a *draft* purchase ("reading…"); extraction runs server-side after the response (Next `after()`); the draft becomes "ready to review" or "failed — retry or fill manually". Fits the real use (photo at the checkout, review at home), never loses work, makes failures visible; "attach invoice later" reuses the same path. Cost: a status field, a retry action, a "To review" section.
- Dropped: on-device OCR without AI — clearly worse on thermal tickets; the user chose accuracy.

## Data model

Migration `migrations/030_purchases.sql` (028/029 are taken by the Finances PR #28; renumber if needed at merge time). All tables owner-scoped through `user_id` (directly or via parent). Money as `NUMERIC(12,2)`; currency `CHAR(3)` default `'EUR'`.

```
purchase_stores
  id UUID PK, user_id TEXT FK user ON DELETE CASCADE
  name VARCHAR(200) NOT NULL
  normalized_name VARCHAR(200) NOT NULL        -- lowercased, trimmed, accents stripped; UNIQUE(user_id, normalized_name)
  tax_id VARCHAR(30) NULL                       -- CIF/NIF if printed
  sector VARCHAR(80) NULL                       -- e.g. "DIY", "Automotive"; extractor proposes, user edits (used by future charts)
  default_return_days INT NOT NULL DEFAULT 30 CHECK (>= 0)
  created_at, updated_at

purchase_assets
  id UUID PK, user_id TEXT FK
  name VARCHAR(150) NOT NULL                    -- "Car – Golf"
  kind TEXT NOT NULL CHECK (kind IN ('vehicle','home','other'))
  reading_unit TEXT NULL CHECK (reading_unit IN ('km','hours'))   -- null = no readings
  archived_at TIMESTAMPTZ NULL
  created_at, updated_at

purchase_asset_readings
  id UUID PK, asset_id UUID FK purchase_assets ON DELETE CASCADE
  value NUMERIC(12,1) NOT NULL CHECK (>= 0)
  read_on DATE NOT NULL
  purchase_item_id UUID NULL FK purchase_items ON DELETE SET NULL   -- "km when these tires were fitted"
  note TEXT NULL
  created_at

purchases
  id UUID PK, user_id TEXT FK
  status TEXT NOT NULL CHECK (status IN ('extracting','needs_review','extraction_failed','confirmed'))
  store_id UUID NULL FK purchase_stores ON DELETE SET NULL   -- required to confirm
  purchased_on DATE NULL                                      -- required to confirm
  total_amount NUMERIC(12,2) NULL, tax_amount NUMERIC(12,2) NULL, currency CHAR(3) NOT NULL DEFAULT 'EUR'
  payment_method TEXT NULL
  return_days INT NULL CHECK (>= 0)            -- set from store default (or document) at review; 0 = no returns
  warranty_months INT NOT NULL DEFAULT 36 CHECK (>= 0)   -- 0 = no warranty
  notes TEXT NULL
  extraction_started_at TIMESTAMPTZ NULL
  created_at, updated_at

purchase_documents
  id UUID PK, purchase_id UUID FK purchases ON DELETE CASCADE
  kind TEXT NOT NULL CHECK (kind IN ('ticket','invoice','other'))
  storage_key TEXT NOT NULL                    -- opaque key from DocumentStorage
  content_type TEXT NOT NULL, size_bytes INT NOT NULL, original_filename TEXT NOT NULL
  extraction_status TEXT NOT NULL CHECK (extraction_status IN ('pending','done','failed'))
  extraction_error TEXT NULL
  extracted_data JSONB NULL                    -- raw normalized extractor output, kept for audit/re-merge
  merge_reviewed_at TIMESTAMPTZ NULL           -- when the user resolved its differences (second documents)
  uploaded_at TIMESTAMPTZ DEFAULT NOW()

purchase_items
  id UUID PK, purchase_id UUID FK purchases ON DELETE CASCADE
  position INT NOT NULL
  description TEXT NOT NULL, brand TEXT NULL, model TEXT NULL, reference TEXT NULL  -- EAN/SKU/ref as printed
  quantity NUMERIC(10,3) NOT NULL DEFAULT 1, unit_price NUMERIC(12,2) NULL, line_total NUMERIC(12,2) NULL
  asset_id UUID NULL FK purchase_assets ON DELETE SET NULL
  return_days_override INT NULL CHECK (>= 0)
  warranty_months_override INT NULL CHECK (>= 0)
  notes TEXT NULL
  created_at, updated_at
```

**Deadlines are derived, not stored**, by a pure, unit-tested function:
`returnEndsOn = purchasedOn + (item.returnDaysOverride ?? purchase.returnDays)` days;
`warrantyEndsOn = purchasedOn + (item.warrantyMonthsOverride ?? purchase.warrantyMonths)` months. `0` means "none". The list shows the nearest upcoming deadline per purchase. (Future alerts will query the same function.)

**Store defaults:** when a store is created (from extraction or manually) it gets `default_return_days = 30`; editing it updates future purchases only. At review, a purchase's `return_days` is pre-filled from the document if a return period is printed, else from the store. Seed nothing — the user sets Bauhaus/Leroy to 100 once.

## Provider interfaces (owned by us)

`src/lib/purchases/extraction/`:

```ts
export interface DocumentExtractor {
  extract(input: { bytes: Uint8Array; mediaType: SupportedMediaType }): Promise<Result<ExtractedPurchase, ExtractionError>>;
}
```

- `ExtractedPurchase` is our own normalized type: store `{ name, taxId, address, sector }`, `purchasedOn`, `documentKind` (ticket/invoice), `currency`, `total`, `tax`, `paymentMethod`, `returnPolicyDays`, `warrantyMonths`, `items[] { description, brand, model, reference, quantity, unitPrice, lineTotal, warrantyMonths }`, and `confidenceNotes[]` (anything illegible). Every field nullable — "not found" is `null`, never invented.
- `anthropic-extractor.ts` — the only file importing `@anthropic-ai/sdk`. Model from env `PURCHASES_EXTRACTION_MODEL` (default `claude-sonnet-5-5`), key `ANTHROPIC_API_KEY`. Uses structured outputs (`output_config.format` with a JSON schema) so the response is validated JSON; images as `image` blocks, PDFs as `document` blocks; server-side refusal fallback enabled. Maps to `ExtractedPurchase`.
- `index.ts` exports a `getDocumentExtractor()` factory; tests inject a fake.

`src/lib/purchases/storage/`:

```ts
export interface DocumentStorage {
  put(key: string, file: Blob, contentType: string): Promise<{ storageKey: string }>;
  get(storageKey: string): Promise<{ body: ReadableStream; contentType: string } | null>;
  delete(storageKey: string): Promise<void>;
}
```

- `vercel-blob-storage.ts` — `@vercel/blob` with `access: 'private'` (supported by the installed 2.8.2). Files are only served through `GET /api/purchases/documents/[id]`, which checks session + ownership and streams the blob.

## Flows

**New purchase (upload):** `POST /api/purchases/uploads` (route handler: multipart, max 4.5 MB — Vercel's request limit). Accepts JPEG/PNG/WebP/PDF. On the client, images are downscaled to ≤ 2000 px long edge and re-encoded as JPEG via canvas (keeps uploads small and turns iPhone HEIC into a supported format). The handler: auth + role → store file → insert `purchases(status='extracting')` + `purchase_documents(pending)` → respond with the purchase id → `after()` runs extraction → writes `extracted_data`, pre-fills the purchase, creates/matches the store by `normalized_name`, inserts items → `status='needs_review'` (or `extraction_failed` with the error). A purchase stuck in `extracting` for > 5 min is shown as failed. **Retry** re-runs extraction on the stored file. **Fill manually** opens the review form empty.

**Manual purchase (no document):** "Add without document" creates a draft in `needs_review` with an empty form (lost ticket, cash purchase); a document can be attached later.

**Review & confirm:** `/purchases/[id]` shows the document(s) beside an editable form (store picker with "new store" + its return days, date, totals, payment method, return days, warranty, items table). Confirm requires store and date; sets `status='confirmed'`. Before confirming, everything is editable and nothing counts in lists/deadlines.

**Attach another document (ticket → invoice):** same upload, targeting an existing purchase. Its extraction **only fills empty fields** and stores the rest as *differences* (`extracted_data` vs current values). If the purchase has no items, extracted items are inserted; if it has items, extracted items are offered as suggestions, not merged. A confirmed purchase stays confirmed; it shows a "New document read — N differences to review" banner; the user accepts per field or dismisses (`merge_reviewed_at`).

**Assets & readings:** `/purchases/assets` (list/create/archive) and `/purchases/assets/[id]` (reading history + linked items). In review, linking an item to an asset with a `reading_unit` shows "km at purchase/fit" → saved as a reading dated `purchased_on`, linked to the item.

**Delete:** deleting a purchase deletes its documents from storage; deleting a document deletes the file. Both ask for confirmation (existing `window.confirm` pattern until issue #20 lands).

## Screens

- `/purchases` — upload button (prominent / FAB on mobile), **"To review"** section (extracting / needs review / failed), then confirmed purchases newest first: store, date, total, item count, nearest deadline badge ("Return: 12 days", "Warranty: 2 y 4 m").
- `/purchases/[id]` — review/detail (above): documents panel with thumbnails and viewer, form, items with expandable "deadlines & asset" row.
- `/purchases/assets`, `/purchases/assets/[id]`.
- `/purchases/stores` — list of stores with editable return days and sector.

Designs (approved): https://claude.ai/artifact/5KAj8LVB1La5wQbcmDF95G — linked from each UI issue. Two refinements from the design round: the document kind (ticket/invoice) is detected by the AI rather than asked at upload, and is editable on the review screen; the review screen has **Save** (stays draft) and **Confirm**.

## Codebase conventions to follow

- App role: `APP_ROLE.PURCHASES = "purchases"`, `requirePurchases()` guard, `purchases/layout.tsx` guard, launcher card gated `isAdmin || role`, `Admin.appRole_purchases` label (es/en). No migration needed for the role.
- Server actions in `src/app/actions/purchases.ts`; services in `src/lib/services/purchases/` (SQL via `query` from `@/lib/db`, always filtered by `user_id`); Result pattern for expected failures.
- Styling with **CSS Modules** (what every existing app uses), not Tailwind.
- All UI text in `messages/{es,en}.json` under `Purchases.*`.
- Dependency added: `@anthropic-ai/sdk` (exact version) — justification: official SDK for the chosen provider, isolated in one adapter file.
- Env vars: `ANTHROPIC_API_KEY`, `PURCHASES_EXTRACTION_MODEL` (optional); `BLOB_READ_WRITE_TOKEN` already exists.

## Testing

- Vitest units: deadline calculation (overrides, 0 = none, month arithmetic at month ends), store-name normalization, merge rules (fill-empty / differences / item suggestions), extractor response → `ExtractedPurchase` mapping (SDK mocked), upload validation (type/size), ownership checks in services.
- The repo has no Playwright setup today; E2E is out of scope for the MVP (can be its own issue).
- One manual check against real tickets (thermal ticket photo, PDF invoice) before calling extraction done.

## Privacy note

Documents are sent to the Anthropic API for extraction (API data is not used for training by default). Files are stored privately in Vercel Blob; only the owner can fetch them.

## Calls left to the builder

- Exact JSON schema wording and extraction prompt (must say: never invent, `null` when absent, Spanish tickets, thermal-print abbreviations).
- Client image downscaling details; thumbnail rendering for PDFs (first-page preview or a generic PDF icon is fine).
- Exact Spanish/English copy.
- Index choices beyond the obvious foreign keys and `(user_id, status)`.
