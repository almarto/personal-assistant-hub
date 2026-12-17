# Edit the home cards — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Execution is native (the user's standing choice): no subagent per task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let each user reorder, hide and show the cards on the home page, with an iOS-like edit mode.

**Architecture:** Pure modules in `src/lib/hub` hold the card ids, who can see each card, the layout rules, the save queue and the gesture geometry. The home page reads the saved layout on the server and passes it to a client component, `HubCards`, which renders the cards and edit mode. While dragging, the DOM order stays fixed and cards move with CSS transforms; the new order is applied on drop. This keeps the touch alive, since moving the pressed element in the DOM can end it.

**Tech Stack:** Next.js 16 App Router, React, next-intl, `pg`, CSS modules, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-17-edit-home-cards-design.md`. **Visuals:** [Home cards edit mode](https://claude.ai/artifact/EUf6fcZnax4hyqsPzqiz56).

## Global Constraints

- `pnpm` only; no new packages; strict TypeScript, no `any`.
- Phone means `max-width: 600px`: compact cards (icon and title), one column, the same size in and out of edit mode.
- Hold: 500 ms, cancelled by moving more than 10px. Touch areas: at least 44px.
- Hiding never changes access. The trip-planner-only redirect stays.
- New CSS uses `src/systemUI/theme.css` tokens only; add a token if one is missing.
- Every message exists in `messages/es.json` and `messages/en.json`.
- Client code never imports a value from a module that imports `@/lib/db`.
- Tests are `.ts` in a Node environment; components use `createElement` + `renderToStaticMarkup`. Gestures are checked in a browser in Task 5.
- Run `pnpm migrate` only after confirming that `.env` points to the local database. Never run the production migration: the deployment does it.

## Review Focus

1. The layout cannot be read. Vercel previews skip migrations, so the table may be missing there: the home page must still open, in the default order (Task 2).
2. Several quick changes, or a save that fails while another is waiting: the last change wins, and a failure never undoes a newer change (Task 3).
3. A card loses access and later gets it back: it returns to its place, and editing meanwhile does not lose it (Task 1).
4. The touch is interrupted (a call, a second finger): the drag is cancelled and nothing stays lifted (Task 4).
5. Leaving the page and coming back with the back button: the new order shows, not the old one (Task 2, checked in Task 5).

## Files

| File | Responsibility |
| --- | --- |
| `src/lib/hub/cards.ts` (new) | Card ids in default order; which ones a user can open |
| `src/lib/hub/layout.ts` (new) | Layout type; validate, complete, move, hide, show |
| `src/lib/hub/layout-saver.ts` (new) | Save queue |
| `src/lib/hub/drag.ts` (new) | Hold tolerance, drop target, card offsets, edge scrolling |
| `migrations/034_hub_layouts.sql`, `src/lib/services/hub-layouts.ts` (new) | Storage |
| `src/app/actions/hub.ts` (new) | Save action |
| `src/app/[locale]/hub/HubCards.tsx`, `HubCard.tsx`, `card-details.ts`, `HubCards.module.css` (new) | Cards and edit mode. `card-details.ts` maps each id to its address and icon |
| `src/app/[locale]/hub/use-card-drag.ts` (new) | Pointer events for holding and dragging |
| `src/app/[locale]/page.tsx`, `page.module.css`, `messages/*.json` | Wiring; card CSS moves out; copy |

`hub/` has no `page.tsx`, so it adds no address.

---

### Task 1: Layout rules

**Files:** Create `src/lib/hub/cards.ts`, `layout.ts` and their `.test.ts`.

**Produces:**

```ts
// cards.ts: the ids are the existing "Launcher" message keys
export const HUB_CARD_IDS = ["babyTracker", "schedule", "inventory", "renovations",
  "commute", "wellness", "purchases", "tripPlanner", "finances"] as const;
export type HubCardId = (typeof HUB_CARD_IDS)[number];
export function availableCards(user: {
  isAdmin: boolean; appRoles: AppRole[]; hasWellnessFamily: boolean;
}): HubCardId[];

// layout.ts
export interface HubLayout { visible: HubCardId[]; hidden: HubCardId[] }
export function parseLayout(value: unknown): HubLayout | null; // strict, for input
export function completeLayout(saved: { visible: string[]; hidden: string[] } | null,
  available: HubCardId[]): HubLayout;                          // tolerant, for stored data
export function moveCard(layout: HubLayout, id: HubCardId, target: HubCardId): HubLayout;
export function hideCard(layout: HubLayout, id: HubCardId): HubLayout;
export function showCard(layout: HubLayout, id: HubCardId): HubLayout;
```

- [ ] **Step 1: Write the failing tests**
  - `availableCards`: a user with no roles gets the first five; `hasWellnessFamily` adds `wellness`; each of the three roles adds its card; an admin without a family gets all except `wellness` (as today).
  - `completeLayout(null, available)` → `{ visible: available, hidden: [] }`.
  - A new available card goes to the end of `visible`; one in `hidden` stays hidden.
  - A saved card that is not available keeps its place: saved `["finances","schedule"]` with only `schedule` available → `visible` is still `["finances","schedule"]`. An unavailable card that was never saved is not added.
  - Unknown ids and repeats in stored data are dropped.
  - `moveCard` on `[a,b,c,d]`: `a` to `c` → `[b,c,a,d]`; `d` to `b` → `[a,d,b,c]`; onto itself, or with either card hidden → unchanged. With an unavailable card in between, it stays in the list.
  - `hideCard` appends to `hidden`; `showCard` appends to `visible`; repeating either changes nothing.
  - `parseLayout` → `null` for: `null`, a string, a missing list, a non-string id, an unknown id, a repeat within a list, the same id in both lists. A valid value keeps only `visible` and `hidden`.
- [ ] **Step 2:** `pnpm test src/lib/hub` → FAIL, modules missing.
- [ ] **Step 3: Implement.** `moveCard` takes the target's index before removing the card, then inserts there.
- [ ] **Step 4:** `pnpm test src/lib/hub` → PASS.
- [ ] **Step 5: Commit** `feat(hub): add the rules for a personal card layout`

### Task 2: Storage and save action

**Files:** Create the migration, `src/lib/services/hub-layouts.ts` + test, `src/app/actions/hub.ts` + test.

**Consumes:** `parseLayout`, `completeLayout`, `HubLayout`.

**Produces:**

```ts
export async function getHubLayout(userId: string, available: HubCardId[]): Promise<HubLayout>;
export async function saveHubLayout(userId: string, layout: HubLayout): Promise<void>;
// actions/hub.ts
export async function saveHubLayoutAction(layout: unknown): Promise<{ success: boolean }>;
```

```sql
CREATE TABLE IF NOT EXISTS hub_layouts (
    user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
    visible TEXT[] NOT NULL DEFAULT '{}',
    hidden TEXT[] NOT NULL DEFAULT '{}',
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
```

- [ ] **Step 1: Write the failing tests**, mocking `@/lib/db`, `@/lib/session` and `next/cache`
  - `getHubLayout`: no row → default; a row → completed; **the query rejects → default, and `console.error` is called**.
  - `saveHubLayout`: one upsert (`ON CONFLICT (user_id) DO UPDATE`) with `[userId, visible, hidden]`.
  - `saveHubLayoutAction`: no session, or an invalid layout → `{ success: false }` and nothing saved; valid → saved with the session's user id, `revalidatePath("/[locale]", "page")` called, `{ success: true }`; the query rejects → `{ success: false }` and logged.
- [ ] **Step 2:** `pnpm test hub` → FAIL.
- [ ] **Step 3: Implement.** The revalidation also clears the browser's copy of the page, which the back button would otherwise show.
- [ ] **Step 4:** `pnpm test hub` → PASS.
- [ ] **Step 5:** Confirm that the host in `.env`'s `DATABASE_URL` is local, printing only the host. Run `pnpm migrate` → `034_hub_layouts.sql completed successfully`.
- [ ] **Step 6: Commit** `feat(hub): store each user's card layout`

### Task 3: Cards with Edit, hide and show

Usable without dragging: the Edit button, `−`, `+`, arrow keys and saving.

**Files:** Create `src/lib/hub/layout-saver.ts` + test, `HubCards.tsx` + `HubCards.test.ts`, `HubCard.tsx`, `card-details.ts`, `HubCards.module.css`. Modify `page.tsx`, `page.module.css`, `messages/*.json`.

**Produces:**

```ts
export function createLayoutSaver(options: {
  saved: HubLayout;
  save: (layout: HubLayout) => Promise<{ success: boolean }>;
  onFailure: (lastSaved: HubLayout) => void;
}): (layout: HubLayout) => void;

export function HubCards(props: { initialLayout: HubLayout; available: HubCardId[] }): ReactElement;
```

**Copy** (`HomePage`):

| Key | es | en |
| --- | --- | --- |
| `edit` / `done` | Editar / Listo | Edit / Done |
| `hidden` | Ocultas | Hidden |
| `hideCard` / `showCard` | Ocultar {app} / Mostrar {app} | Hide {app} / Show {app} |
| `moveHint` | Usa las flechas para mover la tarjeta | Use the arrow keys to move the card |
| `moved` | {app}: posición {position} de {total} | {app}: position {position} of {total} |
| `allHidden` | Has ocultado todas las aplicaciones. Pulsa Editar para mostrarlas. | You have hidden every app. Press Edit to show them. |
| `saveError` | No se han podido guardar los cambios. Inténtalo de nuevo. | Your changes could not be saved. Try again. |

- [ ] **Step 1: Write the failing tests**
  - Saver: one change → one save. Three changes during a save → one more save, with the last. Failure with nothing waiting → `onFailure` with the last layout that did save. Failure with a change waiting → no `onFailure`; the waiting one is saved. A rejected promise counts as a failure.
  - `HubCards` markup: cards follow the layout's order; hidden and unavailable cards are absent; each link has its address; all hidden → `allHidden` shows; no `−` or `+` outside edit mode.
  - Every card id has a title and description in both message files.
- [ ] **Step 2:** `pnpm test hub` → FAIL.
- [ ] **Step 3: Implement**
  - `page.tsx` loads roles and family together with `Promise.all`, then the layout after the trip-planner redirect. It renders `HubCards`, which includes the "Applications" heading and the Edit button.
  - State holds the full layout, with unavailable cards; rendering filters them out.
  - Each card stays the same `Link` element in both modes, so an active touch survives. In edit mode `onClick` calls `preventDefault`.
  - Left and up arrows move a card one visible place back, right and down one forward. Focus stays on the card, and `moved` is announced in an `aria-live="polite"` region. Escape ends editing.
  - After `−` or `+`, focus goes to the same card's button in its new place.
  - CSS from the mockup. Grid rows have equal heights (`grid-auto-rows: 1fr`). The wiggle stops under `prefers-reduced-motion`.
- [ ] **Step 4:** `pnpm test`, `pnpm tsc --noEmit`, `pnpm lint` → all pass.
- [ ] **Step 5: Commit** `feat(hub): hide, show and reorder the home cards`

### Task 4: Hold and drag

**Files:** Create `src/lib/hub/drag.ts` + test, `use-card-drag.ts`. Modify `HubCards.tsx`, `HubCard.tsx`, `HubCards.module.css`.

**Produces:**

```ts
export interface Point { x: number; y: number }
export interface Box { left: number; top: number; width: number; height: number }
export const HOLD_MS = 500;
export function exceedsTolerance(start: Point, now: Point): boolean; // more than 10px
export function closestBox(boxes: Box[], point: Point): number;      // nearest centre
export function offsetsWhileDragging(boxes: Box[], from: number, to: number): Point[];
export function edgeScroll(y: number, viewportHeight: number): number; // px per frame

export function useCardDrag(options: {
  isEditing: boolean;
  onHold: () => void;
  onDrop: (id: HubCardId, target: HubCardId) => void;
}): { drag: DragState | null; listRef: RefObject<HTMLUListElement | null>;
      onPointerDown: (id: HubCardId, event: React.PointerEvent) => void };
```

- [ ] **Step 1: Write the failing tests**
  - `exceedsTolerance`: 10px → false, 11px → true, diagonal (8, 8) → true.
  - `closestBox`: in a 3-column grid, a point over the fifth box → 4; far below the list → the nearest box in the last row.
  - `offsetsWhileDragging`: for three 56px rows with 10px gaps, 0 → 2 moves boxes 1 and 2 by -66px, and box 0 gets `{0, 0}` because it follows the finger; `from === to` → all zero.
  - `edgeScroll`: 0 in the middle; negative within 60px of the top, positive within 60px of the bottom; never beyond ±12.
- [ ] **Step 2:** `pnpm test src/lib/hub` → FAIL.
- [ ] **Step 3: Implement**
  - Boxes are measured once when the drag starts, in page coordinates, so scrolling does not shift them.
  - `pointermove`, `pointerup` and `pointercancel` are listened to on `window` for the length of the press, and only for the pointer that started it.
  - Outside edit mode, the hold starts editing and the same press continues as a drag. In edit mode, dragging a visible card starts after the 10px tolerance. Mouse: primary button only.
  - A non-passive `touchmove` listener on the list calls `preventDefault` once the hold has fired or a drag is active. In edit mode, visible cards have `touch-action: none`.
  - `pointercancel`, a second pointer, Escape or unmounting clears the timer and the drag without changing the order.
  - Cards have `-webkit-touch-callout: none`, `user-select: none` and `draggable={false}`. `contextmenu` is prevented during a press or in edit mode, so right click still works otherwise.
  - Transitions apply only during a drag, so nothing animates when the new order is applied.
- [ ] **Step 4:** `pnpm test`, `pnpm tsc --noEmit`, `pnpm lint` → all pass.
- [ ] **Step 5: Commit** `feat(hub): hold a card to edit and drag to reorder`

### Task 5: Check in the browser

- [ ] **Step 1:** `pnpm build` → succeeds. Run the app and sign in with a local user.
- [ ] **Step 2:** At 390px with touch, 320px, and 1280px with a mouse, in Spanish and English: hold, keep holding and drag, drop, hide, show, Done, reload. The order and hidden cards persist.
- [ ] **Step 3:** Outside edit mode: a tap opens the app, and a swipe that starts on a card scrolls the page.
- [ ] **Step 4:** Reorder, open an app, go back → the new order shows. Interrupt a drag with a second finger → nothing stays lifted.
- [ ] **Step 5:** Reorder offline → the order returns to the last saved one, and the message shows.
- [ ] **Step 6:** Keyboard only: Edit, move a card, hide it, show it, Escape.
- [ ] **Step 7:** Compare with the mockup, and fix and commit any differences.
- [ ] **Step 8 (user, on the iPhone):** holding a card does not open the link preview, and holding then dragging does not scroll the page.
