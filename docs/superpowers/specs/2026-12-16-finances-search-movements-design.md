# Finances: search movements (#26)

**Why:** find a movement by merchant, description or amount without paging through months by hand.

Visual design: "Buscar movimientos" boards in the [Finances App Design canvas](https://claude.ai/artifact/Q4DsVqfgG4kTe1z2Km7dpg) (approved).

## Approaches

- **Browser filters the month, server components search the history (picked):** month results are instant, and the history search reuses the page's own data loading. The movement list becomes a client component.
- Server does all the searching: a single path, but every pause in typing costs a round trip, and all search text goes in the address.
- Send the whole history to the browser: grows with every sync and puts all the bank's data on the page.

## Decided with the user

- A full-width search bar under "Movimientos", with a text box and an "Importe" button that opens "Desde", "Hasta" and quick ranges.
- Text matches the counterparty or the description. Text and amount can be combined.
- The search covers the selected account (or all accounts) and the selected month.
- No results in the month: a "Buscar en todo el histórico" button shows every match in the stored history. With results, the same action is a quieter link under them.
- The search starts in the browser, on the month shown. Once the user asks for the history, the server provides all the results, including those of the month that was on screen; the two sources are never merged.
- History results are grouped by month, and "Volver a {month}" replaces the month switcher.

## Builder's calls

**Matching**

- One pure function, `matchesSearch`, holds the rules. The browser uses it for the month and the server uses it for the history, so the two cannot disagree.
- Accents and capitals are ignored. Matches are highlighted.
- Amounts ignore the sign, so 50–100 finds expenses and income. Both ends are included, and reversed limits are swapped. Comparison is in cents.
- Amounts accept a comma or a dot as the decimal separator. A value that cannot be read is marked invalid and not applied.

**History**

- The history search is a page navigation: `?scope=all&q=…&min=…&max=…`, plus the account. `page.tsx` reads it and renders the results on the server. There is no API route or server action.
- The server loads the movements of that bank and account from Postgres, filters them with `matchesSearch`, and sends only the matches to the browser. No migration or Postgres extension is needed. If a history ever grows too large for this, the filter can move into SQL.
- Queries keep the existing check that the bank belongs to the user.
- In history, edits to the search update the address after a 300 ms pause, replacing the current history entry. While a view is still loading, the edit adds an entry instead, so Back still reaches the view on screen. Changing account keeps the search.
- Emptying the box stays in the history with the last results, ready for another word. "Volver a {month}" and "Quitar filtros" leave it.
- `scope=all` without a usable filter shows the normal month view.
- Nothing found in the history: the message says how far back the stored movements go.

**Month**

- Month searches stay out of the address: they survive changing month or account, but not a reload. Search text reaches the address, and possibly hosting logs, only when searching the history. Speed Insights gets the page address without its query.
- Pending movements are filtered too, in both views.
- Day totals are hidden while searching, because they would only add up the matches.
- "Quitar filtros" clears everything and returns to the month.

**Look**

- Colours come from `theme.css` tokens; missing ones are added there.
- Copy in Spanish and English.

## Out of scope

Searching across banks, filtering by date range or by income/expense, saved searches.

## Tasks

1. `matchesSearch`, amount parsing and highlight splitting, with unit tests.
2. History query and `getBankDetail` support for the history view, with tests.
3. Client search bar and movement list, with component tests.
4. Page wiring: search params, account links, month switcher and "Volver a {month}".
5. Messages, theme tokens and styles, checked at desktop and phone widths.
