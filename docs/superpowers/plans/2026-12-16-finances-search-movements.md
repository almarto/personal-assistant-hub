# Finances: search movements — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Execution is native (the user's standing choice): no subagent per task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Search a bank's movements by text and amount: instantly within the month shown, and on the server across the whole stored history.

**Architecture:** A pure module, `search.ts`, holds the matching rules. The movements section becomes a client component that filters the month with it. "Buscar en todo el histórico" navigates to `?scope=all&q=…&min=…&max=…`; the page's server component then loads all stored movements, filters them with the same module and sends only the matches.

**Tech Stack:** Next.js 16 App Router, React, next-intl, `pg`, CSS modules, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-16-finances-search-movements-design.md`. **Visuals:** the "Buscar movimientos" boards in the [canvas](https://claude.ai/artifact/Q4DsVqfgG4kTe1z2Km7dpg).

## Global Constraints

- `pnpm` only; no new packages; strict TypeScript, no `any`.
- No migration, API route or server action.
- Client code never imports a value from a module that imports `@/lib/db`; `import type` is fine.
- Text ignores accents and capitals. Amounts ignore the sign, include both ends, swap reversed limits and compare in cents.
- In history, edits reach the address after 300 ms, with `replace`.
- All queries keep the `c.user_id = $1` check.
- New CSS uses `src/systemUI/theme.css` tokens only; touch targets are at least 44px.
- Every message exists in `messages/es.json` and `messages/en.json`.
- Tests are `.ts` in a Node environment: components are tested with `createElement` + `renderToStaticMarkup`, as in `DangerConfirm.test.ts`. Typing and clicking are checked by hand in Task 5.

## Review Focus

1. Bank text with repeated spaces or decomposed accents: searching what the screen shows must find it (Task 1).
2. Amounts typed the Spanish way: `1.500` means 1500 and `1.500,50` means 1500.50 (Task 1).
3. Switching account, or clearing the search, before the 300 ms pause ends: the address must use the current account and search (Task 3).
4. Hand-edited addresses, such as `?scope=all&q=a&q=b` or `min=abc`: no crash; unusable values are ignored (Task 3).
5. Movements with neither counterparty nor description: findable by amount, never by text, and no crash (Task 1).

## Files

`F` = `src/lib/services/finances`, `D` = `src/app/[locale]/finances/[connectionId]`.

| File | Responsibility |
| --- | --- |
| `F/search.ts` (new) | Matching rules, amount parsing, highlight splitting |
| `F/grouping.ts` (new) | Group by day and by month; moved out of `detail.ts`, which the browser cannot import |
| `F/transactions.ts`, `F/detail.ts` | Whole-history query; month or history view |
| `D/detail-params.ts` (new) | Build and read the page's address |
| `D/components/MovementSearchBar.tsx` + `.module.css` (new) | Text box, amount panel, quick ranges |
| `D/components/MovementsSection.tsx` (new) | Client state; ties search, month switcher and list together |
| `D/components/TransactionList.tsx`, `MonthSwitcher.tsx` | Now usable in the browser; highlights and history view |
| `D/page.tsx`, `finances/format.ts`, `theme.css`, `messages/*.json` | Wiring, month and range labels, tokens, copy |

---

### Task 1: Matching rules

**Files:** Create `F/search.ts`, `F/search.test.ts`. Modify `F/display.ts` (export `toCents`).

**Produces:**

```ts
export interface MovementSearch { text: string; min: string; max: string } // as typed
export const EMPTY_SEARCH: MovementSearch;
export type AmountInput =
  | { kind: "empty" } | { kind: "invalid" } | { kind: "amount"; cents: bigint };
export function parseAmountInput(value: string): AmountInput;
/** Trimmed text; amounts that cannot be read become "". */
export function usableSearch(search: MovementSearch): MovementSearch;
export function isSearching(search: MovementSearch): boolean; // any usable filter
export function isSameSearch(a: MovementSearch, b: MovementSearch): boolean;
export function matchesSearch(
  tx: Pick<StoredTransaction, "amount" | "counterparty" | "description">,
  search: MovementSearch
): boolean;
export function splitMatch(text: string, searchText: string):
  { before: string; match: string; after: string };
```

- [ ] **Step 1: Write the failing tests**

```ts
// parseAmountInput → cents
["20", 2000], ["20,5", 2050], ["20.50", 2050], ["1.500", 150000],
["1.500,50", 150050], ["1,500.50", 150050], [" 20 € ", 2000], ["-50", 5000]
// "" and "  " → empty; "abc", "1.2.3", "20,505,1" → invalid

// matchesSearch, with tx { counterparty: "Café Central", description: "Pago  con tarjeta", amount: "-50.00" }
{ text: "cafe" } → true          { text: "PAGO CON" } → true (double space collapsed)
{ text: "repsol" } → false       {} → true
{ min: "50", max: "100" } → true { min: "100", max: "50" } → true (swapped)
{ min: "50.01" } → false         { text: "cafe", min: "60" } → false
{ min: "abc" } → true (not applied)
// counterparty "Café" matches "café"
// counterparty and description null: { text: "a" } → false, { min: "50" } → true
// amount "50.00" matches { min: "50", max: "50" }

// splitMatch
splitMatch("El Café Central", "cafe") → { before: "El ", match: "Café", after: " Central" }
splitMatch("Repsol", "cafe") and splitMatch("Repsol", "") → { before: "Repsol", match: "", after: "" }

// isSearching: EMPTY_SEARCH, { text: "  " } and { min: "abc" } → false; { max: "20" } → true
```

- [ ] **Step 2:** Run `pnpm vitest run src/lib/services/finances/search.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** Display text is first normalized to NFC with whitespace collapsed. Folding then maps each UTF-16 unit to the first unit of its NFD form, lower-cased, so folded and displayed text have equal length and indices line up for `splitMatch`. A separator followed by exactly three digits is a thousands separator; one followed by one or two digits at the end is the decimal separator.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit `feat(finances): add movement matching rules`.

### Task 2: Month and history data

**Files:** Create `F/grouping.ts`, `F/grouping.test.ts`. Modify `F/transactions.ts`, `F/detail.ts` and their tests.

**Consumes:** `MovementSearch`, `isSearching`, `matchesSearch`.

**Produces:**

```ts
// grouping.ts
export interface TransactionDay { date: string; total: MoneyAmount[]; transactions: StoredTransaction[] }
export interface TransactionMonth { month: string; transactions: StoredTransaction[] } // "YYYY-MM", "" if undated
export function filingDate(tx: StoredTransaction): string;
export function groupByDay(txs: StoredTransaction[]): TransactionDay[];     // newest first
export function groupByMonth(txs: StoredTransaction[]): TransactionMonth[]; // newest first

// transactions.ts: month null = every stored month
listTransactions(userId, connectionId, filter: { accountId: string | null; month: string | null })

// detail.ts
getBankDetail(userId, connectionId, params: {
  accountId: string | null; month: string | null; history: MovementSearch | null; now: Date;
})
// BankDetailData: `pending` and `days` are replaced by
//   transactions: StoredTransaction[]; history: MovementSearch | null
```

- [ ] **Step 1: Write the failing tests**
  - `groupByDay`: move the existing grouping assertions from `detail.test.ts` here, unchanged.
  - `groupByMonth`: bookings on `2026-10-27`, `2026-11-02`, `2026-10-03` → months `["2026-11", "2026-10"]`, with October's two in input order.
  - `listTransactions` with `month: null` passes `["u-1", CONNECTION_ID, null, null]`, and the SQL contains `$4::text IS NULL` and `user_id = $`.
  - `getBankDetail` with `history: { text: "netflix", min: "", max: "" }` calls `listTransactions` with `month: null`, returns only the matching booked and pending movements, and returns `history` as given.
  - `getBankDetail` with `history: EMPTY_SEARCH` lists `2026-11` and returns `history: null`.
  - Add `history: null` to the existing `getBankDetail` calls.
- [ ] **Step 2:** Run `pnpm vitest run src/lib/services/finances`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** The SQL condition becomes `($4::text IS NULL OR t.status = 'pending' OR to_char(…) = $4)`.
- [ ] **Step 4:** Run the same command. Expected: PASS. (`page.tsx` does not compile until Task 5; commit Tasks 2–5 in order on the branch.)
- [ ] **Step 5:** Commit `feat(finances): load a bank's whole history for a search`.

### Task 3: Page address

**Files:** Create `D/detail-params.ts`, `D/detail-params.test.ts`. Remove `detailHref` from `page.tsx`.

**Consumes:** `MovementSearch`, `usableSearch`, `isSearching`, `isSameSearch`.

**Produces:**

```ts
export interface DetailView { account: string | null; month: string | null; history: MovementSearch | null }
export type DetailSearchParams = Record<string, string | string[] | undefined>;
export function readDetailView(params: DetailSearchParams): DetailView;
export function detailHref(connectionId: string, view: DetailView): string;
/** Where history must go after an edit; null when the address is already right. */
export function historyEditHref(connectionId: string, view: DetailView, search: MovementSearch): string | null;
```

- [ ] **Step 1: Write the failing tests**

```ts
detailHref("c-1", { account: "a-1", month: "2026-11", history: { text: "café & co", min: "20", max: "" } })
  → "/finances/c-1?account=a-1&month=2026-11&scope=all&q=caf%C3%A9+%26+co&min=20"
detailHref("c-1", { account: null, month: null, history: null }) → "/finances/c-1"

readDetailView({ scope: "all", q: ["a", "b"], min: "abc" }).history → { text: "a", min: "", max: "" }
readDetailView({ scope: "all", min: "abc" }).history → null
readDetailView({ q: "netflix" }).history → null   // no scope
// detailHref's query read back with readDetailView gives the same view

const view = { account: "a-2", month: "2026-11", history: { text: "net", min: "", max: "" } };
historyEditHref("c-1", view, { text: "net ", min: "x", max: "" }) → null
historyEditHref("c-1", view, { text: "netflix", min: "", max: "" }) → contains "account=a-2" and "q=netflix"
historyEditHref("c-1", view, EMPTY_SEARCH) → "/finances/c-1?account=a-2&month=2026-11"
```

- [ ] **Step 2:** Run `pnpm vitest run detail-params`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** A repeated parameter uses its first value. The month stays in the address during history, so "Volver a {month}" returns to the same one.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit `feat(finances): keep a history search in the page address`.

### Task 4: Search bar and list

**Files:** Create `D/components/MovementSearchBar.tsx`, `MovementSearchBar.module.css`, `movements.test.ts`. Modify `TransactionList.tsx`, `MonthSwitcher.tsx`, `finances/format.ts` + test, `theme.css`, `messages/es.json`, `messages/en.json`.

**Produces:**

```ts
// format.ts
export function formatMonth(month: string, locale: string): string; // "noviembre de 2026"
export function capitalize(text: string, locale: string): string;
/** Whole amounts without decimals. `currency` null: plain numbers. Null when both ends are null. */
export function formatAmountRange(min: number | null, max: number | null, currency: string | null, locale: string):
  { kind: "between" | "from" | "to"; label: string } | null;

MovementSearchBar(props: {
  search: MovementSearch; onChange: (search: MovementSearch) => void;
  currency: string | null; defaultPanelOpen?: boolean;
})

TransactionList(props: {
  transactions: StoredTransaction[]; view: "month" | "history";
  search: MovementSearch | null; // highlights matches and hides day totals
  accountTitles: Map<string, string> | null; today: string;
  emptyState: React.ReactNode; footer?: React.ReactNode;
})
```

Quick ranges `[min, max]`: `["", "20"]`, `["20", "50"]`, `["50", "100"]`, `["100", "500"]`, `["500", ""]`. Pressing the active one clears it.

Copy, under `Finances.detail.search`:

| Key | es | en |
| --- | --- | --- |
| `label` | Buscar movimientos | Search movements |
| `placeholder` | Comercio o concepto | Merchant or description |
| `clearText` | Borrar texto | Clear text |
| `amount` | Importe | Amount |
| `from` / `to` | Desde / Hasta | From / To |
| `noLimit` | Sin límite | No limit |
| `rangeFrom` / `rangeTo` | Desde {amount} / Hasta {amount} | From {amount} / Up to {amount} |
| `invalidAmount` | Escribe un importe, por ejemplo 20 o 20,50 | Enter an amount, for example 20 or 20.50 |
| `count` | {count, plural, one {# movimiento} other {# movimientos}} | {count, plural, one {# movement} other {# movements}} |
| `inMonth` / `inHistory` | en {month} / en todo el histórico | in {month} / in the full history |
| `clear` | Quitar filtros | Clear filters |
| `searchHistory` | Buscar en todo el histórico | Search the full history |
| `backToMonth` / `backToMovements` | Volver a {month} / Volver a los movimientos | Back to {month} / Back to movements |
| `emptyMonth` | Nada en {month} | Nothing in {month} |
| `emptyHistory` | Nada en todo el histórico | Nothing in the full history |
| `emptyHint` | Ningún movimiento coincide con la búsqueda. | No movements match your search. |
| `storedSince` | Solo guardamos movimientos desde {month}. | We only store movements since {month}. |

- [ ] **Step 1: Write the failing tests**
  - `formatMonth("2026-11", "es")` → `"noviembre de 2026"`.
  - `formatAmountRange`: `(50, 100, "EUR", "es")` is `between` and its label contains `50`, `100` and `€`; `(50, 50, …)` has no `~`; `(null, 20, …)` is `to`; `(null, null, …)` is `null`.
  - Search bar: the input is named "Search movements"; with `defaultPanelOpen` and `min: "abc"`, the HTML contains `aria-invalid="true"` and the `invalidAmount` text; with `min: "50", max: "100"`, exactly one quick range has `aria-pressed="true"`.
  - List, month view with a search: contains `<mark`, and the day header has no total. Without a search: no `<mark`, total shown.
  - List, history view: one heading per month with its count, and each row shows its date.
  - List with no transactions renders `emptyState`.
- [ ] **Step 2:** Run `pnpm vitest run finances`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement**, following the boards. `TransactionList` and `MonthSwitcher` stop being async and use `useTranslations` and `useLocale`. Highlight only the counterparty and description, never the account name. Ranges use `Intl.NumberFormat#formatRange`, except when both ends are equal. Add to `theme.css`: `--color-on-primary`, `--color-primary-soft`, `--color-primary-soft-text`, `--color-focus-ring`, `--color-highlight`.
- [ ] **Step 4:** Run the same command. Expected: PASS. `grep -nE '#[0-9a-fA-F]{3,8}|rgba?\(' MovementSearchBar.module.css` prints nothing.
- [ ] **Step 5:** Commit `feat(finances): add the movement search bar and results`.

### Task 5: Put it together

**Files:** Create `D/components/MovementsSection.tsx`. Modify `D/page.tsx`, `D/page.module.css`, `movements.test.ts`.

**Consumes:** everything above.

**Produces:**

```ts
MovementsSection(props: {
  connectionId: string; view: DetailView; // resolved account and month, not the raw parameters
  months: string[]; transactions: StoredTransaction[];
  currency: string | null; // the bank's only currency, or null if it has several
  accountTitles: Map<string, string> | null; today: string;
})
```

- [ ] **Step 1: Write the failing tests** (static render, `next/navigation` mocked)
  - Month view without a search: month switcher shown, no "Search the full history".
  - History view with one match: "Back to November 2026" replaces the switcher, the search box holds the text, and the count reads "1 movement in the full history".
  - History view without matches: shows `emptyHistory` and "since October 2026" for `months: ["2026-11", "2026-10"]`.
- [ ] **Step 2:** Run `pnpm vitest run movements`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - State: `search`, starting from `view.history ?? EMPTY_SEARCH`. What is typed wins while the page is open.
  - Month: `transactions.filter((tx) => matchesSearch(tx, search))`. No results → `searchHistory` as the main button; results → the same action as a quiet link in `footer`. Both `router.push` the history address.
  - History: an effect calls `historyEditHref` and, if it is not null, `router.replace`s after 300 ms. It depends on the search and the view and clears its timer, so a changed account is never overwritten. Highlights and the count use `view.history`, the search those results belong to. Navigations run in `useTransition`; while pending, the list gets `aria-busy` and is dimmed.
  - "Quitar filtros" empties the search and, in history, pushes the month address. "Volver a {month}" keeps the text. Use `useRouter` and `Link` from `@/i18n/routing` with `scroll: false`.
  - `page.tsx`: `readDetailView(await searchParams)`; the account links carry `detail.history`.
- [ ] **Step 4:** Run `pnpm lint && pnpm exec tsc --noEmit && pnpm test && pnpm build`. Expected: all pass.
- [ ] **Step 5: Check by hand** against local data, at 1280px and 390px, in both languages:
  - Typing filters the month with no network request.
  - The history button includes the current month's matches.
  - Editing in history updates the address once per pause.
  - Changing account right after typing keeps the new account and the text.
  - Reload and Back work in history.
  - Clearing the text in history returns to the month.
- [ ] **Step 6:** Commit `feat(finances): search movements by text and amount (#26)`.
