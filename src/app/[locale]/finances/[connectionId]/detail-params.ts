import type { MovementSearch } from "@/lib/services/finances/search";
import {
  isSameSearch,
  isSearching,
  usableSearch,
} from "@/lib/services/finances/search";

const HISTORY_SCOPE = "all";

/** What the bank detail page shows, as kept in its address. */
export interface DetailView {
  account: string | null;
  month: string | null;
  /** A search over every stored month; the month is kept to return to it. */
  history: MovementSearch | null;
}

export type DetailSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) || null;
}

export function readDetailView(params: DetailSearchParams): DetailView {
  const search = usableSearch({
    text: firstValue(params.q) ?? "",
    min: firstValue(params.min) ?? "",
    max: firstValue(params.max) ?? "",
  });
  const inHistory =
    firstValue(params.scope) === HISTORY_SCOPE && isSearching(search);
  return {
    account: firstValue(params.account),
    month: firstValue(params.month),
    history: inHistory ? search : null,
  };
}

export function detailHref(connectionId: string, view: DetailView): string {
  const query = new URLSearchParams();
  if (view.account) query.set("account", view.account);
  if (view.month) query.set("month", view.month);
  if (view.history) {
    const { text, min, max } = usableSearch(view.history);
    query.set("scope", HISTORY_SCOPE);
    if (text) query.set("q", text);
    if (min) query.set("min", min);
    if (max) query.set("max", max);
  }
  const search = query.toString();
  return `/finances/${connectionId}${search ? `?${search}` : ""}`;
}

/** Where the history must go after an edit; null when it is already there. */
export function historyEditHref(
  connectionId: string,
  view: DetailView,
  search: MovementSearch
): string | null {
  if (!view.history || isSameSearch(view.history, search)) return null;
  return detailHref(connectionId, {
    ...view,
    history: isSearching(search) ? search : null,
  });
}

/**
 * The search to put in the box when `view` arrives while heading to `target`:
 * a history page we did not ask for was reached with Back or Forward. Null
 * keeps what is typed.
 */
export function historyToAdopt(
  target: DetailView,
  view: DetailView
): MovementSearch | null {
  if (!view.history) return null;
  const isExpected =
    target.history !== null && isSameSearch(target.history, view.history);
  return isExpected ? null : view.history;
}
