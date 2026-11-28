# Purchases App (MVP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (user preference: native execution, no subagent-driven development). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new hub app, `purchases`, to upload tickets/invoices, extract their data with Claude Sonnet 5.5, review and confirm purchases, and track return/warranty deadlines and asset readings.

**Architecture:** Draft-first flow: an upload stores the file in private Vercel Blob, creates a draft purchase and runs extraction in `after()`. AI and storage sit behind in-house interfaces (`DocumentExtractor`, `DocumentStorage`); app code depends only on them. Deadlines and merge rules are pure, unit-tested functions; SQL lives in owner-scoped services.

**Tech Stack:** Next.js 16 App Router, TypeScript strict, PostgreSQL via `pg` (`query` from `@/lib/db`), Vercel Blob (private), `@anthropic-ai/sdk`, next-intl, CSS Modules, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-purchases-design.md`

**Designs (approved):** https://claude.ai/artifact/5KAj8LVB1La5wQbcmDF95G — app theme colour teal `#0f766e` (PageLayout theme `"purchases"`), Spanish copy as drawn.

## Global Constraints

- pnpm only; new dependency `@anthropic-ai/sdk` pinned exact (`pnpm add @anthropic-ai/sdk@1.14.0 --save-exact`), imported **only** in `src/lib/purchases/extraction/anthropic-extractor.ts`.
- `@vercel/blob` imported **only** in `src/lib/purchases/storage/vercel-blob-storage.ts`, always `access: 'private'`.
- Model from env `PURCHASES_EXTRACTION_MODEL`, default `claude-sonnet-5-5`; key `ANTHROPIC_API_KEY`.
- Every service query filters by `user_id` (directly or via the owning purchase/asset).
- Defaults: store `default_return_days` = 30; purchase `warranty_months` = 36; `0` means "none" for both.
- Accepted by the server: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`; max 4.5 MB (4_718_592 bytes). The client accepts those **plus HEIC/HEIF** and converts every image (HEIC included) to JPEG ≤ 2000 px long edge before upload; only the JPEG is stored and sent to the AI. If the browser can't decode a HEIC, show a clear message (open in Safari / export as JPEG) — no server-side HEIC conversion in the MVP.
- A purchase in `extracting` whose `extraction_started_at` is older than 5 minutes is treated as `extraction_failed`.
- Styling: CSS Modules + `src/systemUI` components. All copy in `messages/{es,en}.json` under `Purchases.*`; launcher "Compras y Garantías" / "Purchases & Warranties".
- No `any`; Result pattern for expected failures. Migration file `migrations/030_purchases.sql`.
- UI tasks implement the approved Claude Design mockups linked in their issue.

## Review Focus

1. **Another user's ids** (purchase, document, asset, reading, store) must yield "not found" everywhere — services and the document route. → tests in Tasks 3, 4, 5.
2. **Month-end warranty math** (bought 31 Jan + 1 month → 28/29 Feb; leap years) must not overflow into March. → Task 2.
3. **A second document never overwrites reviewed values** — conflicting fields become differences; existing items are never replaced. → Task 2 (merge) and Task 7.
4. **Model returns garbage/partial JSON, refuses, or times out** — the purchase ends `extraction_failed` with the file kept and retry available, never stuck in `extracting`. → Tasks 6, 7.
5. **iPhone HEIC photos** — converted to JPEG in the browser before upload; when the browser can't decode them (Chrome/Firefox desktop) the user gets a clear message, and anything unsupported/oversized that still reaches the server is rejected with a 400 and nothing stored. → Tasks 7, 8.

---

## Issue map

| Issue | Tasks |
|---|---|
| Purchases: app foundation (role, layout, launcher, schema, domain logic) | 1, 2 |
| Purchases: data services (stores, assets, purchases) | 3 |
| Purchases: private document storage + authenticated document route | 4, 5 |
| Purchases: AI extraction provider (Sonnet 5.5 behind DocumentExtractor) | 6 |
| Purchases: upload flow with background extraction, retry and manual purchase | 7 |
| Purchases: purchase list screen | 8 |
| Purchases: review & confirm screen | 9 |
| Purchases: attach another document and review differences | 10 |
| Purchases: assets & readings screens | 11 |
| Purchases: stores screen | 12 |

Follow-up issues (not in this plan): server-side HEIC conversion (only if the browser-only path proves annoying), search, spending charts, item lifetime by km, deadline email alerts, sharing with another user, Playwright E2E.

---

### Task 1: App scaffold — role, guard, layout, launcher, migration, i18n

**Files:**
- Modify: `src/lib/types/roles.ts` (add `PURCHASES: "purchases"`), `src/lib/auth-guards.ts` (add `requirePurchases()`), `src/app/[locale]/page.tsx` (launcher card), `src/systemUI/components/PageLayout/PageLayout.tsx` + `src/systemUI/theme.css` (theme `"purchases"`), `messages/es.json`, `messages/en.json`
- Create: `src/app/[locale]/purchases/layout.tsx`, `src/app/[locale]/purchases/page.tsx` (placeholder heading), `migrations/030_purchases.sql`, `src/lib/types/result.ts`

**Interfaces:**
- Produces: `APP_ROLE.PURCHASES`; `requirePurchases(): Promise<Session>`; `type Result<T, E> = { ok: true; value: T } | { ok: false; error: E }` with `ok<T>(value)` / `err<E>(error)`; tables exactly as in the spec's Data model section.

- [ ] **Step 1:** Write `migrations/030_purchases.sql` with the six tables, checks and FKs from the spec, plus indexes `purchases(user_id, status)`, `purchase_items(purchase_id)`, `purchase_documents(purchase_id)`, `purchase_asset_readings(asset_id, read_on)`. `purchase_asset_readings` is created after `purchase_items` (FK).
- [ ] **Step 2:** Run `pnpm migrate` against the local DB. Expected: migration 030 applied, no errors.
- [ ] **Step 3:** Add role, guard, `layout.tsx` (copy `schedule/layout.tsx` with `APP_ROLE.PURCHASES`, callbackUrl `/purchases`, theme `"purchases"`), launcher card gated by `isAdmin || appRoles.includes(APP_ROLE.PURCHASES)` with the `Receipt` lucide icon, `Admin.appRole_purchases` ("Compras" / "Purchases"), `Launcher.purchases.{title,description}`, `Purchases.title`.
- [ ] **Step 4:** Run `pnpm tsc --noEmit && pnpm lint && pnpm test`. Expected: all pass. Manually: a non-admin without the role is redirected to `/`; admin sees the card.
- [ ] **Step 5:** Commit `feat(purchases): scaffold app, role and schema`.

### Task 2: Domain logic — types, deadlines, store-name normalization, merge rules

**Files:**
- Create: `src/lib/purchases/types.ts`, `src/lib/purchases/deadlines.ts`, `src/lib/purchases/normalize.ts`, `src/lib/purchases/merge.ts`
- Test: `src/lib/purchases/deadlines.test.ts`, `normalize.test.ts`, `merge.test.ts`

**Interfaces:**
- Produces (`types.ts`): `PURCHASE_STATUS` / `DOCUMENT_KIND` / `ASSET_KIND` / `READING_UNIT` as `as const` objects + union types; `ExtractedItem { description: string; brand, model, reference: string | null; quantity: number | null; unitPrice, lineTotal: number | null; warrantyMonths: number | null }`; `ExtractedPurchase { store: { name: string | null; taxId, address, sector: string | null }; documentKind: DocumentKind | null; purchasedOn: string | null /* YYYY-MM-DD */; currency: string | null; total, tax: number | null; paymentMethod: string | null; returnPolicyDays, warrantyMonths: number | null; items: ExtractedItem[]; confidenceNotes: string[] }`; `PurchaseFields { purchasedOn: string | null; totalAmount, taxAmount: number | null; currency: string; paymentMethod: string | null; returnDays: number | null; warrantyMonths: number }`; row types `Store`, `Asset`, `AssetReading`, `Purchase`, `PurchaseItem`, `PurchaseDocument` (camelCase mirrors of the tables).
- Produces: `computeItemDeadlines(purchase: Pick<PurchaseFields,'purchasedOn'|'returnDays'|'warrantyMonths'>, item: Pick<PurchaseItem,'returnDaysOverride'|'warrantyMonthsOverride'>): { returnEndsOn: string | null; warrantyEndsOn: string | null }`; `nearestUpcomingDeadline(purchase, items, today: string): { kind: 'return' | 'warranty'; endsOn: string; daysLeft: number } | null`; `normalizeStoreName(name: string): string`; `mergeExtraction(current: PurchaseFields, existingItemCount: number, extracted: ExtractedPurchase): { fill: Partial<PurchaseFields>; differences: { field: keyof PurchaseFields; current: string | number; extracted: string | number }[]; itemsToInsert: ExtractedItem[]; itemSuggestions: ExtractedItem[] }`

- [ ] **Step 1: Write failing tests**

```ts
// deadlines.test.ts
expect(computeItemDeadlines({ purchasedOn: "2026-11-20", returnDays: 30, warrantyMonths: 36 }, { returnDaysOverride: null, warrantyMonthsOverride: null }))
  .toEqual({ returnEndsOn: "2026-12-20", warrantyEndsOn: "2029-11-20" });
expect(computeItemDeadlines({ purchasedOn: "2026-01-31", returnDays: 100, warrantyMonths: 1 }, { returnDaysOverride: null, warrantyMonthsOverride: null }).warrantyEndsOn).toBe("2026-02-28");
expect(computeItemDeadlines({ purchasedOn: "2028-01-31", returnDays: 0, warrantyMonths: 1 }, { returnDaysOverride: null, warrantyMonthsOverride: null }))
  .toEqual({ returnEndsOn: null, warrantyEndsOn: "2028-02-29" });            // 0 = none; leap year
expect(computeItemDeadlines({ purchasedOn: "2026-11-20", returnDays: 30, warrantyMonths: 36 }, { returnDaysOverride: 0, warrantyMonthsOverride: 60 }))
  .toEqual({ returnEndsOn: null, warrantyEndsOn: "2031-11-20" });           // item overrides win
expect(computeItemDeadlines({ purchasedOn: null, returnDays: 30, warrantyMonths: 36 }, noOverrides)).toEqual({ returnEndsOn: null, warrantyEndsOn: null });
// nearestUpcomingDeadline: picks the soonest future date across items; ignores past ones; null when all past/none
// normalize.test.ts
expect(normalizeStoreName("  Leroy Merlín España S.L.U. ")).toBe("leroy merlin espana");
expect(normalizeStoreName("BAUHAUS  S.A.")).toBe("bauhaus");
// merge.test.ts
// empty current fields are filled; equal values produce nothing; a different non-empty value → differences entry, not fill
// existingItemCount 0 → itemsToInsert = extracted.items, itemSuggestions = []; > 0 → the reverse
// extracted returnPolicyDays/warrantyMonths only fill when current returnDays is null / warrantyMonths is the 36 default
```

- [ ] **Step 2:** Run `pnpm vitest run src/lib/purchases`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement. Dates are plain `YYYY-MM-DD` strings handled in UTC; month addition clamps to the last day of the target month. Normalization: NFD + strip diacritics, lowercase, remove `.`/`,`, collapse whitespace, drop trailing legal suffix tokens `sa`, `sl`, `slu`, `sau`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(purchases): add deadline, normalization and merge logic`.

### Task 3: Data services

**Files:**
- Create: `src/lib/services/purchases/stores.ts`, `assets.ts`, `purchases.ts`, `mappers.ts` (row → camelCase)
- Test: `stores.test.ts`, `assets.test.ts`, `purchases.test.ts` (mock `@/lib/db` like `src/lib/services/commute/config.test.ts`)

**Interfaces:**
- Consumes: Task 2 types, `Result`.
- Produces:
  - stores: `listStores(userId): Promise<Store[]>`; `findOrCreateStore(userId, input: { name: string; taxId: string | null; sector: string | null }): Promise<Store>` (match on `normalized_name`, `INSERT … ON CONFLICT (user_id, normalized_name) DO UPDATE SET updated_at = NOW() RETURNING *`); `updateStore(userId, storeId, patch: { name?: string; sector?: string | null; defaultReturnDays?: number }): Promise<Result<Store, 'not_found'>>`
  - assets: `listAssets(userId, opts: { includeArchived: boolean }): Promise<Asset[]>`; `createAsset(userId, input: { name; kind: AssetKind; readingUnit: ReadingUnit | null }): Promise<Asset>`; `updateAsset(userId, assetId, patch)`, `archiveAsset(userId, assetId)` → `Result<Asset,'not_found'>`; `getAssetDetail(userId, assetId): Promise<{ asset: Asset; readings: AssetReading[]; items: (PurchaseItem & { purchasedOn: string | null; storeName: string | null })[] } | null>`; `addReading(userId, assetId, input: { value: number; readOn: string; purchaseItemId: string | null; note: string | null }): Promise<Result<AssetReading,'not_found'>>`; `deleteReading(userId, readingId): Promise<Result<void,'not_found'>>`
  - purchases: `createDraftPurchase(userId, status: 'extracting' | 'needs_review'): Promise<string>`; `listPurchases(userId): Promise<{ toReview: PurchaseSummary[]; confirmed: PurchaseSummary[] }>` (`PurchaseSummary { id; status; storeName: string | null; purchasedOn; totalAmount; currency; itemCount: number; nearestDeadline: ReturnType<typeof nearestUpcomingDeadline>; hasUnreviewedDocument: boolean }`; stale `extracting` (> 5 min) reported as `extraction_failed`); `getPurchaseDetail(userId, purchaseId): Promise<{ purchase: Purchase; store: Store | null; items: PurchaseItem[]; documents: PurchaseDocument[] } | null>`; `updatePurchase(userId, purchaseId, patch: Partial<PurchaseFields> & { storeId?: string | null; notes?: string | null }): Promise<Result<void,'not_found'>>`; `saveItems(userId, purchaseId, items: ItemInput[]): Promise<Result<void,'not_found'>>` (replace-all in one transaction via `pool.connect()`; `ItemInput` = item fields without ids/timestamps, ordered by array index → `position`); `confirmPurchase(userId, purchaseId): Promise<Result<void,'not_found'|'missing_store'|'missing_date'>>`; `deletePurchase(userId, purchaseId): Promise<Result<{ storageKeys: string[] },'not_found'>>`; `addDocument(userId, purchaseId, doc: { storageKey; contentType; sizeBytes; originalFilename }): Promise<Result<PurchaseDocument,'not_found'>>`; `getDocumentForUser(userId, documentId): Promise<PurchaseDocument | null>`; `markExtractionStarted(purchaseId)`, `recordExtractionResult(documentId, outcome: { status: 'done'; data: ExtractedPurchase } | { status: 'failed'; error: string })` (on `done`, also sets the document `kind` from `data.documentKind` when not null), `setPurchaseStatus(purchaseId, status)`, `markDocumentMergeReviewed(userId, documentId)`, `setDocumentKind(userId, documentId, kind: DocumentKind): Promise<Result<void,'not_found'>>`, `deleteDocument(userId, documentId): Promise<Result<{ storageKey: string },'not_found'>>`

- [ ] **Step 1: Write failing tests** — for each service, assert the SQL params include `userId` and the result mapping; key cases:
  - `getPurchaseDetail("user-2", id)` when the purchase row query returns no rows → `null` (ownership).
  - `confirmPurchase` returns `err('missing_store')` when `store_id` is null, `err('missing_date')` when `purchased_on` is null, else updates `status = 'confirmed'`.
  - `listPurchases` maps a row with `status='extracting'` and `extraction_started_at` 6 minutes ago to `extraction_failed`.
  - `findOrCreateStore` passes `normalizeStoreName(name)` as the conflict key.
  - `addReading` / `getAssetDetail` with another user's asset → `err('not_found')` / `null`.
- [ ] **Step 2:** Run `pnpm vitest run src/lib/services/purchases`. Expected: FAIL.
- [ ] **Step 3:** Implement the services.
- [ ] **Step 4:** Run tests + `pnpm tsc --noEmit`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(purchases): add data services`.

### Task 4: DocumentStorage interface + Vercel Blob adapter

**Files:**
- Create: `src/lib/purchases/storage/types.ts`, `vercel-blob-storage.ts`, `index.ts`
- Test: `src/lib/purchases/storage/vercel-blob-storage.test.ts` (mock `@vercel/blob`)

**Interfaces:**
- Produces: `interface DocumentStorage { put(key: string, file: Blob, contentType: string): Promise<{ storageKey: string }>; get(storageKey: string): Promise<{ body: ReadableStream<Uint8Array>; contentType: string } | null>; delete(storageKey: string): Promise<void> }`; `getDocumentStorage(): DocumentStorage`; key format `purchases/{userId}/{purchaseId}/{uuid}.{ext}` built by `buildDocumentKey(userId, purchaseId, contentType)`.

- [ ] **Step 1:** Failing tests: `put` calls blob `put` with `{ access: 'private', contentType, addRandomSuffix: false }` and returns the blob `pathname` as `storageKey`; `get` returns `null` when blob `get` throws `BlobNotFoundError`; `buildDocumentKey(…, 'application/pdf')` ends in `.pdf`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(purchases): add private document storage`.

### Task 5: Authenticated document route

**Files:**
- Create: `src/app/api/purchases/documents/[id]/route.ts`, `src/lib/purchases/access.ts`
- Test: `src/app/api/purchases/documents/[id]/route.test.ts`

**Interfaces:**
- Consumes: `getDocumentForUser`, `getDocumentStorage`, `userHasAppRole`.
- Produces: `GET /api/purchases/documents/:id` → streams the file with its `Content-Type`, `Cache-Control: private, no-store`, `Content-Disposition: inline`; 401 no session, 403 no role, 404 not owner/missing. `requirePurchasesApiSession(): Promise<Result<{ userId: string }, 401 | 403>>` in `access.ts` (reused by Task 7).

- [ ] **Step 1:** Failing tests for 401, 403, 404 (document of another user → `getDocumentForUser` returns null), 200 with headers.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(purchases): serve documents through an authenticated route`.

### Task 6: DocumentExtractor interface + Anthropic adapter

**Files:**
- Create: `src/lib/purchases/extraction/types.ts`, `schema.ts` (JSON schema + prompt), `anthropic-extractor.ts`, `index.ts`
- Modify: `package.json` / `pnpm-lock.yaml` (add SDK), `.env.example` if present (`ANTHROPIC_API_KEY`, `PURCHASES_EXTRACTION_MODEL`)
- Test: `src/lib/purchases/extraction/anthropic-extractor.test.ts` (mock `@anthropic-ai/sdk`)

**Interfaces:**
- Produces: `type SupportedMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'`; `type ExtractionError = { code: 'refused' | 'invalid_response' | 'provider_error'; message: string }`; `interface DocumentExtractor { extract(input: { bytes: Uint8Array; mediaType: SupportedMediaType }): Promise<Result<ExtractedPurchase, ExtractionError>> }`; `getDocumentExtractor(): DocumentExtractor`.

- [ ] **Step 1:** Failing tests:
  - image input → request has an `image` base64 block; PDF → `document` block; `model` = env value or `claude-sonnet-5-5`; `output_config.format` carries the schema.
  - valid JSON text → `ok(ExtractedPurchase)` with `"12,50"`-style strings never reaching the result (schema numbers only).
  - `stop_reason: 'refusal'` → `err({ code: 'refused' })`; unparsable JSON or schema-invalid payload → `err({ code: 'invalid_response' })`; SDK `APIError` → `err({ code: 'provider_error' })`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** `pnpm add @anthropic-ai/sdk@1.14.0 --save-exact`; implement with `client.messages.create({ model, max_tokens: 16000, output_config: { effort: 'medium', format: { type: 'json_schema', schema } }, … })` plus server-side refusal fallback (`fallbacks: 'default'` with beta `server-side-fallback-2026-07-01` via `client.beta.messages.create`). Prompt rules: Spanish tickets, thermal abbreviations, never invent — `null` when absent, dates as `YYYY-MM-DD`, decimals as numbers. Validate the parsed payload with a small hand-written guard in `schema.ts` (no zod).
- [ ] **Step 4:** Run → PASS. Then one manual run with a real ticket photo and a real PDF invoice (`pnpm tsx scripts/try-extraction.ts <file>` — throwaway, not committed); check every printed line is captured.
- [ ] **Step 5:** Commit `feat(purchases): add Sonnet document extractor behind DocumentExtractor`.

### Task 7: Upload flow — draft, background extraction, retry, manual purchase

**Files:**
- Create: `src/app/api/purchases/uploads/route.ts`, `src/lib/purchases/upload-validation.ts`, `src/lib/purchases/run-extraction.ts`, `src/app/actions/purchases.ts` (start; later tasks add to it)
- Test: `upload-validation.test.ts`, `run-extraction.test.ts`, `src/app/api/purchases/uploads/route.test.ts`

**Interfaces:**
- Consumes: Tasks 2–6.
- Produces:
  - `POST /api/purchases/uploads` multipart `{ file, purchaseId?: string }` — no kind is asked at upload; the document starts as `other` and `runExtraction` sets it from `ExtractedPurchase.documentKind` → `201 { purchaseId, documentId }`; schedules `after(() => runExtraction(...))`.
  - `validateUpload(file: { type: string; size: number }): Result<SupportedMediaType, 'unsupported_type' | 'too_large' | 'empty'>`
  - `runExtraction(deps: { extractor: DocumentExtractor; storage: DocumentStorage }, args: { userId: string; purchaseId: string; documentId: string }): Promise<void>` — new purchase (status `extracting`): fill fields, `findOrCreateStore`, `return_days` = document value ?? store default, insert items, status `needs_review`. Existing purchase: apply `mergeExtraction` fill + `itemsToInsert`; differences/suggestions stay in `extracted_data`; status unchanged (`confirmed` stays). Any failure → `recordExtractionResult(failed)` and, for a new purchase, status `extraction_failed`. Never throws.
  - Server actions: `retryExtractionAction(purchaseId)`, `createManualPurchaseAction(): Promise<{ purchaseId: string }>` (status `needs_review`, empty).

- [ ] **Step 1:** Failing tests:
  - `validateUpload({ type: 'image/heic', size: 1000 })` → `err('unsupported_type')`; 4_718_593 bytes → `err('too_large')`; 0 → `err('empty')`.
  - route: invalid file → 400 and storage `put` never called; another user's `purchaseId` → 404; valid → 201 and `after` called once.
  - `runExtraction` with a fake extractor returning `err(refused)` → document `failed`, purchase `extraction_failed`; extractor throwing → same; success on new purchase → store created, items inserted, status `needs_review`, `return_days` from store default when document has none; success on existing confirmed purchase with items → no items inserted, status stays `confirmed`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (route handler `export const maxDuration = 60`). **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(purchases): upload documents with background extraction`.

### Task 8: Purchase list screen (`/purchases`)

**Files:**
- Modify: `src/app/[locale]/purchases/page.tsx`
- Create: `src/app/[locale]/purchases/components/UploadButton.tsx` (client: file/camera input `accept="image/*,.heic,.heif,application/pdf"` (camera option via a second input with `capture="environment"`), `prepareUpload`, POST, navigate to `/purchases/{id}`), `src/lib/purchases/downscale-image.ts`, `components/PurchaseRow.tsx`, `components/DeadlineBadge.tsx`, CSS modules
- Test: `src/lib/purchases/deadline-label.test.ts` for `formatDaysLeft(daysLeft: number, locale): string`; `src/lib/purchases/downscale-image.test.ts` for `targetDimensions`

**Interfaces:** Consumes `listPurchases`, `createManualPurchaseAction`. Produces `prepareUpload(file: File): Promise<Result<File, 'heic_not_supported' | 'unreadable'>>` in `downscale-image.ts` (PDF passes through; images decoded with `createImageBitmap`, drawn to a canvas at `targetDimensions(width, height, 2000)`, exported `image/jpeg` quality 0.85, renamed `.jpg`; decode failure on `image/heic`/`image/heif` or a `.heic`/`.heif` name → `err('heic_not_supported')`); `targetDimensions(w, h, max): { width; height }` (pure, keeps aspect ratio, never upscales); `formatDaysLeft` (e.g. `12` → "12 días" / "12 days"; `≥ 365` → "2 a 4 m" / "2 y 4 m").

- [ ] **Step 1:** Failing tests for `formatDaysLeft` (0, 12, 400, 851 days, both locales) and `targetDimensions` (`4032×3024, 2000` → `2000×1500`; `800×600` unchanged; portrait `3024×4032` → `1500×2000`).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement the page per the approved design: "To review" section (extracting with spinner + auto-refresh via `router.refresh()` every 5 s while any item is extracting; failed with Retry), confirmed list, empty state, "Add without document". **Step 4:** Run tests + `pnpm tsc --noEmit`; manual check on mobile viewport.
- [ ] **Step 5:** Commit `feat(purchases): add purchase list`.

### Task 9: Review & confirm screen (`/purchases/[id]`)

**Files:**
- Create: `src/app/[locale]/purchases/[id]/page.tsx`, `components/PurchaseForm.tsx` (client), `components/ItemsEditor.tsx`, `components/StorePicker.tsx`, `components/DocumentsPanel.tsx`, CSS modules
- Modify: `src/app/actions/purchases.ts`
- Test: `src/app/actions/purchases.test.ts`

**Interfaces:**
- Consumes: `getPurchaseDetail`, `updatePurchase`, `saveItems`, `confirmPurchase`, `listStores`, `findOrCreateStore`, `listAssets`, `addReading`, `deletePurchase`, `deleteDocument`, storage `delete`.
- Produces actions: `savePurchaseAction(purchaseId, input: { fields: PurchaseFields & { storeId: string | null; notes: string | null }; items: (ItemInput & { reading: { value: number } | null })[] }): Promise<Result<void, 'not_found' | 'invalid'>>` (a reading is saved dated `purchasedOn`, linked to the item, only when the item's asset has a `readingUnit`); `confirmPurchaseAction(purchaseId)`; `createStoreAction(input: { name; defaultReturnDays })`; `deletePurchaseAction(purchaseId)` (deletes blobs after the rows); `deleteDocumentAction(documentId)`; `setDocumentKindAction(documentId, kind: DocumentKind)` (the user corrects ticket/invoice detected by the AI). The screen has **Guardar** (saves, stays draft) and **Confirmar compra** (saves then confirms).

- [ ] **Step 1:** Failing tests: actions call `requirePurchases()` first; `savePurchaseAction` with a reading on an item whose asset has `readingUnit: null` → no `addReading`; `deletePurchaseAction` deletes every returned storage key; negative amounts / `returnDays < 0` → `err('invalid')`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement per design: document viewer beside the form (stacked on mobile), confidence notes shown as warnings, store picker pre-fills `returnDays` from the store, items with expandable "deadlines & asset" row showing computed end dates, Confirm disabled until store + date. **Step 4:** Run tests + tsc; manual run through a real upload.
- [ ] **Step 5:** Commit `feat(purchases): add review and confirm screen`.

### Task 10: Attach another document + review differences

**Files:**
- Modify: `src/app/[locale]/purchases/[id]/page.tsx`, `components/DocumentsPanel.tsx` (attach button reusing `UploadButton` with `purchaseId`), `src/app/actions/purchases.ts`
- Create: `components/DifferencesReview.tsx`
- Test: extend `src/app/actions/purchases.test.ts`

**Interfaces:**
- Consumes: `mergeExtraction` (recomputed from `extracted_data` against current values), `markDocumentMergeReviewed`.
- Produces: `resolveDocumentDifferencesAction(documentId, input: { acceptFields: (keyof PurchaseFields)[]; addSuggestedItemIndexes: number[] }): Promise<Result<void,'not_found'>>` — applies accepted fields, appends chosen suggested items, sets `merge_reviewed_at`.

- [ ] **Step 1:** Failing tests: accepted fields updated, others untouched; suggested items appended after existing positions; another user's document → `err('not_found')`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement the banner "New document read — N differences" and the per-field accept UI per design. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(purchases): attach documents and review differences`.

### Task 11: Assets & readings screens

**Files:**
- Create: `src/app/[locale]/purchases/assets/page.tsx`, `assets/[id]/page.tsx`, components + CSS modules; actions in `src/app/actions/purchases.ts`
- Test: extend `src/app/actions/purchases.test.ts`

**Interfaces:** Consumes asset services. Produces `createAssetAction`, `updateAssetAction`, `archiveAssetAction`, `addReadingAction(assetId, { value, readOn, note })`, `deleteReadingAction(readingId)`.

- [ ] **Step 1:** Failing tests: `addReadingAction` rejects negative values and future dates (`err('invalid')`); archive hides the asset from the item asset picker (`listAssets({ includeArchived: false })`).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement per design (list with kind icon + latest reading; detail with reading history newest first and linked items with store/date). Add sub-navigation (`SectionSubNav`) Purchases · Assets · Stores. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(purchases): add assets and readings`.

### Task 12: Stores screen

**Files:**
- Create: `src/app/[locale]/purchases/stores/page.tsx`, components + CSS module; action in `src/app/actions/purchases.ts`
- Test: extend `src/app/actions/purchases.test.ts`

**Interfaces:** Produces `updateStoreAction(storeId, patch: { name?: string; sector?: string | null; defaultReturnDays?: number })`.

- [ ] **Step 1:** Failing test: `defaultReturnDays` < 0 or non-integer → `err('invalid')`; valid update calls `updateStore` and does not touch existing purchases.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement per design (inline-editable return days and sector; purchase count per store). **Step 4:** Run → PASS; final `pnpm tsc --noEmit && pnpm lint && pnpm test`.
- [ ] **Step 5:** Commit `feat(purchases): add stores screen`.
