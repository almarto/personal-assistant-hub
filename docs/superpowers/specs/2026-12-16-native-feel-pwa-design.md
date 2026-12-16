# Make the installed web app feel native (#71)

**Why:** the installed app still looks and behaves like a web page: a small icon inside a white square, content that ignores the phone's edges, taps with no response while a page loads, and tabs that are hard to reach.

It stays a PWA. Mockups: [Mobile bottom bar](https://claude.ai/artifact/KK6589Wn6LxMbQABWmPTMi) (private).

## Decided with the user

- **Rule for every app, now and later:** an app split into tabs shows them in a bottom bar on phones. Today that is Wellness, Renovations and Admin. Apps without tabs have no bar.
- On phones, a Home icon replaces the title text in every app.
- Renovations shows all six sections in the bar, with Home at the top left.
- No empty band above the header in the installed app.

## Approaches

| Decision | Picked | Not picked |
|---|---|---|
| Where the bar goes | Only in apps with several sections | A global bar: nine apps that vary by user. No bar: least native |
| Renovations | Six sections, one tap each | Four plus "Más": wider buttons, but three sections need two taps |

## Design

### 1. Bottom bar

- One shared component, used by every app with tabs, at 600px wide or less, the width where the header menu already changes. Wider screens keep the top tabs.
- **Wellness:** Comer, Entreno, Medidas, Compra.
- **Renovations:** Resumen, Grupos, Tareas, Presupuesto, Préstamos, Pagos. "Dinero Prestado" is shortened in the bar only. Changing section stays instant, with no page request.
- The current section is marked with the app's colour, bold text and `aria-current`.
- The bar sits above the home bar and below dialogs. The page gets matching space at the end so nothing is hidden behind it.
- **Admin:** Usuarios, Familias.
- New apps with tabs use the same component, so they get the bar without extra work.

### 2. Home button

On phones, a Home icon replaces the "Personal Assistant Hub" text at the top left in **every** app, so it is always in the same place. Wellness therefore has no Home in its bar.

The header is the same in every app, on phones and computers. Baby showed its title there and had no way home; it now uses the normal header, and its title stays in the page. The "Wellness" heading above the tabs goes away at every width, because each screen has its own title.

### 3. Screen fit

- `viewport-fit=cover`, with `env(safe-area-inset-*)` added to the normal page padding on all four sides.
- The iOS status bar style stays `default`: iOS draws the time and battery in its own strip and the page starts below it. The header keeps its normal 16px of padding.
- `themeColor` changes from white to the page background, so that strip does not look like a separate band.
- Page heights use `100svh` instead of `100vh`. Dialog heights use `dvh`, and their overlays respect the safe areas.

### 4. Icons

- Same logo, with the gradient extended to the edges. No white margin and no rounded corners of our own, since the phone applies its own shape.
- Real PNG files: 180px for Apple, 192px and 512px for the manifest, a 512px `maskable` one with the logo inside the safe zone, and a small one for the browser tab.

### 5. Loading screens

- Seven layouts (Schedule, Trip Planner, Purchases, Finances, Wellness, Profile, Admin) check access before rendering. A `loading.tsx` in the same folder cannot cover that wait.
- The apps move into an `(apps)` route group with a shared `loading.tsx`. URLs do not change.
- Each app also gets its own `loading.tsx` for moving between its pages, reusing `Skeleton`. Inventory loads its data in the browser, so it shows the skeleton in the page itself.
- The shared loading screen does not use `PageLayout`, so it never checks the session or saves the last page.
- Home, sign-in and `/trips/[id]` stay outside the group. A loading screen starts the response with status 200, and trips must keep returning a real 404.

## Not included

- Offline caching (#10), push notifications (#73), Face ID (#72), swipe gestures and page transitions.

## Testing

- **Unit:** the bar (sections, current section, changing section) and the manifest (each icon file exists with its declared size and type).
- **Browser:** the three apps at 375px and 390px wide, in Spanish and English, checking that the six labels fit; a desktop width to confirm the top tabs remain.
- **On the iPhone (user):** no band above the header, the bar clear of the home bar, and the new icon. iOS keeps the old icon until the app is removed from the home screen and added again.
