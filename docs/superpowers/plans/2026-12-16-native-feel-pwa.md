# Native-feeling installed app Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, natively in the current session (the user does not want subagent-driven execution). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the installed app proper icons, a layout that fits the phone, instant loading screens, and a bottom bar in every app that has tabs.

**Architecture:** One presentational `BottomBar` is used by `SectionSubNav` (Wellness, Admin) and by Renovations. `PageLayout` owns the Home icon, the safe areas and the space for the bar. Apps move into an `(apps)` route group whose `loading.tsx` covers the access checks in their layouts.

**Tech Stack:** Next.js 16 App Router, next-intl, CSS Modules, lucide-react, Vitest (node environment). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-16-native-feel-pwa-design.md`

## Global Constraints

- An app split into tabs shows them in a bottom bar on phones. Phone means `max-width: 600px`; wider screens keep the top tabs.
- On phones a Home icon replaces the title text in every app. The hub home page has none.
- The iOS status bar style stays `default`. No extra space above the header.
- Colours come from tokens in `src/systemUI/theme.css`. Only `viewport` and the manifest need literals: `#f7f7f7`, the value of `--color-background`.
- `/trips/[id]`, home and sign-in get no loading screen from this work.
- Every new text exists in `messages/es.json` and `messages/en.json`.
- Touch targets are at least 44px high.
- Before each commit: `pnpm test`, `pnpm tsc --noEmit` and `pnpm lint` pass. Baseline: 52 files, 476 tests.
- Vitest only picks up `src/**/*.test.ts` and has no DOM. Component tests use `createElement` with `renderToStaticMarkup` from `react-dom/server`, and mock `@/i18n/routing` (`Link` as `"a"`).

## Review Focus

1. A nested page such as `/wellness/eating/monday/meal/1` keeps "Comer" marked as current (Task 1).
2. An unknown `?tab=` in Renovations shows Resumen and marks it as current (Task 2).
3. The loading screen must not save the last page or check the session, or it could undo #70 (Task 5).
4. An expired session or missing role still redirects once a loading screen has started the response (Task 5, browser check).
5. The last item on a long page, and buttons in dialogs, are not hidden behind the bar (Task 6, browser check).

---

### Task 1: Bottom bar in Wellness and Admin

**Files:**
- Create: `src/systemUI/components/BottomBar/BottomBar.tsx`, `BottomBar.module.css`
- Modify: `src/systemUI/components/SectionSubNav/SectionSubNav.tsx`, `SectionSubNav.module.css`, `src/systemUI/components/PageLayout/PageLayout.module.css`, `src/systemUI/theme.css`, `src/app/[locale]/wellness/layout.tsx`, `src/app/[locale]/admin/layout.tsx`, `messages/{es,en}.json`
- Test: `src/systemUI/components/SectionSubNav/SectionSubNav.test.ts`

**Interfaces:**
- Produces:

```ts
interface BottomBarItemBase { key: string; label: string; icon: ReactNode; isActive: boolean }
export type BottomBarItem = BottomBarItemBase &
  ({ kind: "link"; href: string } | { kind: "button"; onSelect: () => void });
export function BottomBar(props: { items: BottomBarItem[] }): JSX.Element;
export interface SectionSubNavTab { label: string; href: string; icon: ReactNode }
```

`icon` is an element, not a component, because the layouts are Server Components.

- [ ] **Step 1: Write the failing tests** in `SectionSubNav.test.ts`, with `usePathname` mocked:
  - `"marks the section of a nested page"`: pathname `/wellness/eating/monday/meal/1` → in the bottom bar, only the link to `/wellness/eating` has `aria-current="page"`.
  - `"does not mark a section that only shares a prefix"`: pathname `/wellness/eating-out` → no `aria-current`.
  - `"renders every tab in the top tabs and the bottom bar"`: each `href` appears twice.
- [ ] **Step 2:** `pnpm test SectionSubNav` → FAIL.
- [ ] **Step 3: Implement.**
  - `BottomBar`: a `<nav data-bottom-bar aria-label={t("sections")}>` (`Navigation.sections`: "Secciones" / "Sections"). Links use `Link`; buttons are `<button type="button">`. Both get `aria-current="page"` when active.
  - CSS: hidden above 600px. Below: `position: fixed`, full width, `z-index: 40` (dialogs start at 50), equal columns (`grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr)`), 56px tall plus `--safe-area-bottom`, `--color-surface` background, `--color-border-subtle` top border. Labels 10px, one line, with ellipsis. Active: icon in `--color-primary`, label bold in `--color-text`. Inactive: `--color-text-secondary`.
  - `theme.css`: `--safe-area-top|right|bottom|left: env(safe-area-inset-*, 0px)` and `--bottom-bar-height: 56px`.
  - `PageLayout.module.css`, at 600px or less: `.container:has([data-bottom-bar])` gets bottom padding of bar height + safe area + `--spacing-md`.
  - `SectionSubNav` renders its current content plus `BottomBar`; its top tabs are hidden at 600px or less. Remove its `title` prop and the "Wellness" heading at every width, and check that each Wellness screen has its own `h1`.
  - Icons (lucide, 24px): eating `Utensils`, training `Dumbbell`, measurements `Ruler`, shopping `ShoppingCart`, users `Users`, families `House`. If `House` is confused with the Home icon, use `UsersRound`.
- [ ] **Step 4:** `pnpm test SectionSubNav` → PASS.
- [ ] **Step 5: Commit** `feat(hub): show section tabs in a bottom bar on phones`

### Task 2: Bottom bar in Renovations

**Files:**
- Create: `src/app/[locale]/renovations/lib/tabs.ts`
- Modify: `src/app/[locale]/renovations/RenovationsClient.tsx`, `page.module.css`, `messages/{es,en}.json`
- Test: `src/app/[locale]/renovations/lib/tabs.test.ts`

**Interfaces:**
- Consumes: `BottomBar`, `BottomBarItem` (Task 1).
- Produces: `TABS` (as const, current order), `type Tab`, `parseTab(value: string | null): Tab`.

- [ ] **Step 1: Write the failing test:** `parseTab("payments")` → `"payments"`; `parseTab("unknown")` and `parseTab(null)` → `"summary"`.
- [ ] **Step 2:** `pnpm test renovations/lib/tabs` → FAIL.
- [ ] **Step 3: Implement.** Move the tab list out of the client and render `BottomBar` with `kind: "button"` items calling the existing `setActiveTab`, which keeps `history.replaceState`. After a change of section, scroll to the top. Hide `.tabs` at 600px or less.
  - Icons: summary `ChartPie`, groups `Users`, tasks `ClipboardList`, budgets `PiggyBank`, loans `HandCoins`, payments `Wallet`.
  - The bar uses `tabs.*`, except loans: new key `tabsShort.loans`, "Préstamos" / "Loans".
- [ ] **Step 4:** `pnpm test renovations` → PASS.
- [ ] **Step 5: Commit** `feat(renovations): move sections to a bottom bar on phones`

### Task 3: Home icon and screen fit

**Files:**
- Create: `src/systemUI/components/PageLayout/HomeLink.tsx`
- Modify: `PageLayout.tsx`, `PageLayout.module.css`, `src/app/[locale]/layout.tsx`, `src/app/manifest.ts`, `src/app/[locale]/baby/page.tsx`, `baby/page.module.css`, `messages/{es,en}.json`, and the CSS files listed in Step 3
- Test: `src/systemUI/components/PageLayout/PageLayout.test.ts`

**Interfaces:**
- Produces: `HomeLink(): JSX.Element` (icon on phones, "Personal Assistant Hub" text above 600px). `showLogo={false}` is left only for the hub home page.

- [ ] **Step 1: Write the failing tests**, mocking `Navigation`, `SessionGuard` and `LastPage`:
  - `"links home with an accessible name"`: default props → a link to `/` named `Navigation.home` ("Inicio" / "Home").
  - `"has no home link on the hub"`: `showLogo={false}` with `headerContent` → the title and no link to `/`.
- [ ] **Step 2:** `pnpm test PageLayout` → FAIL.
- [ ] **Step 3: Implement.**
  - The link is at least 44×44px on phones. Baby stops passing `showLogo={false}` and `headerContent`, so it has the normal header at every width; its "yourBabies" `h2` in the page becomes the `h1`, shown once in both the empty and filled states.
  - `viewport`: add `viewportFit: "cover"`; `themeColor` becomes `#f7f7f7`, as does `theme_color` in the manifest. `statusBarStyle` stays `default`.
  - `PageLayout`, landing page and sign-in: normal padding plus the safe area on each side, and the sign-in language switcher too.
  - `100vh` → `100svh` in `PageLayout.module.css`, `page.module.css`, `auth/auth.module.css` and `baby/page.module.css`.
  - `vh` → `dvh` in dialogs: `schedule/SlotEditorModal`, `inventory/page`, `baby/baby`, `renovations/page`, `finances/page` (two), `trips/[id]/page`, `allergenicFoodModal` (two), `ForbiddenFoodModal` (two), and the inline `70vh` in `baby/[id]/CategoryHelpModal.tsx`.
  - Overlays of those dialogs and of `ShareBabyButton`: padding on each side is `max(<current padding>, <safe area>)`. Renovations has none today, so use `--spacing-md`.
- [ ] **Step 4:** `pnpm test PageLayout` → PASS. `grep -rnE "[0-9]vh" src` → no results.
- [ ] **Step 5: Commit** `feat(hub): fit the phone screen and add a home icon`

### Task 4: Icons

**Files:**
- Create: `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `src/app/apple-icon.png` (180px)
- Replace: `src/app/icon.png` (96px, real PNG)
- Delete: `public/icon.png`, which also competes with `src/app/icon.png` for the `/icon.png` address
- Modify: `src/app/manifest.ts`
- Test: `src/app/manifest.test.ts`

- [ ] **Step 1: Write the failing tests.** For each manifest icon, read the file from `public/`: the first 8 bytes are the PNG signature, and the width and height at bytes 16 and 20 match `sizes`. Also assert that 192 and 512 exist with purpose `any`, and 512 with `maskable`. Check the same signature for both files in `src/app`, with 180×180 for Apple.
- [ ] **Step 2:** `pnpm test manifest` → FAIL (the current file is a JPEG).
- [ ] **Step 3: Make the images** with a one-off script in the scratchpad, not committed, using the `sharp` copy that Next already installs.
  - The tile in the current 1024px artwork spans x and y 201–823, with corners of about 140px.
  - Crop to the tile. Give each pixel outside the rounded shape the colour of the nearest point just inside its edge, then blur only those corners.
  - Maskable: the logo tips reach 42% of the width from the centre and the safe zone is 40%, so draw the tile at 88% and extend the edge colours outwards the same way.
  - Output is opaque, with no transparency. Look at every image before continuing: no white, no visible seam at the corners.
- [ ] **Step 4:** Update the manifest. `pnpm test manifest` → PASS.
- [ ] **Step 5: Commit** `feat(hub): use real full-bleed app icons`

### Task 5: Loading screens

**Files:**
- Move with `git mv` into `src/app/[locale]/(apps)/`: `admin`, `baby`, `commute`, `finances`, `inventory`, `profile`, `purchases`, `renovations`, `schedule`, `trip-planner`, `wellness`
- Fix the two imports that depend on the folder: `profile/ProfileClient.tsx` (`UserForm`) and `finances/[connectionId]/components/movements.test.ts` (`messages/en.json`)
- Create: `src/systemUI/components/PageSkeleton/PageSkeleton.tsx`, `PageSkeleton.module.css`, `(apps)/loading.tsx`, and a `loading.tsx` in each app except Renovations, which has one
- Modify: `(apps)/inventory/page.tsx`, `messages/{es,en}.json`
- Test: `src/systemUI/components/PageSkeleton/PageSkeleton.test.ts`

**Interfaces:**
- Consumes: `HomeLink` (Task 3), `Skeleton`.
- Produces: `ContentSkeleton()` (title and three blocks, with `role="status"` and the label `Navigation.loading`, "Cargando" / "Loading") and `PageSkeleton({ theme? })` (the `PageLayout` container and header with `HomeLink`, then `ContentSkeleton`).

- [ ] **Step 1: Move the folders and fix the imports.** `pnpm test && pnpm tsc --noEmit` → PASS. Commit on its own so the diff shows only renames: `refactor(hub): group the apps under one route group`
- [ ] **Step 2: Write the failing test:** mock `SessionGuard` and `LastPage` to render markers. `PageSkeleton` output has a `status` element and a link home, and neither marker.
- [ ] **Step 3:** `pnpm test PageSkeleton` → FAIL.
- [ ] **Step 4: Implement.** `PageSkeleton` goes in `(apps)/loading.tsx` and in the apps whose pages render `PageLayout` themselves: Baby, Commute, Finances and Inventory, with their current theme. `ContentSkeleton` goes in the apps whose layout renders it: Schedule, Trip Planner, Purchases, Profile, Admin and Wellness. Inventory's "Loading..." text becomes `ContentSkeleton`. Skeletons stop pulsing under `prefers-reduced-motion`.
- [ ] **Step 5:** `pnpm test` → PASS. `pnpm build` → succeeds, and its route list has the same addresses as before the move.
- [ ] **Step 6: Commit** `feat(hub): show a loading screen as soon as an app opens`

### Task 6: Check in the browser

No test data is created, changed or deleted: the local `.env` may point at shared data. If signing in is not possible, ask the user to sign in and say which checks were not run.

- [ ] **Step 1:** Run the production build locally and open it at 375×812 and 390×844, in Spanish and English:
  - Wellness, Renovations and Admin: all labels readable without being cut off, the right section marked, and the end of a long page visible above the bar.
  - A Renovations dialog and the header menu appear above the bar.
  - Baby, Finances, Inventory: Home icon present, no bar, header 16px from the top.
- [ ] **Step 2:** At 1280px wide: top tabs and "Personal Assistant Hub" as before, no bar.
- [ ] **Step 3:** With a slowed connection, tap an app on home: the loading screen appears at once. Signed out, `/es/finances` ends at sign-in with its `callbackUrl`. `/es/trips/<unknown id>` still returns a 404 when signed in.
- [ ] **Step 4:** Fix what fails, with a test where the logic allows it, and commit.
- [ ] **Step 5:** Give the user the iPhone checklist: remove and re-add the app, new icon, no band above the header, bar clear of the home bar, rotation, and the keyboard open on a form in Wellness.
