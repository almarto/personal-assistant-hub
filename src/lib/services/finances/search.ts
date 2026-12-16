import { toCents } from "./display";
import type { StoredTransaction } from "./transactions";

/** The search as typed; amounts stay text until they are applied. */
export interface MovementSearch {
  text: string;
  min: string;
  max: string;
}

export const EMPTY_SEARCH: MovementSearch = { text: "", min: "", max: "" };

export type AmountInput =
  { kind: "empty" } | { kind: "invalid" } | { kind: "amount"; cents: bigint };

/**
 * Units, with or without thousands separators, then up to two decimals. A
 * separator with nothing after it is fine: the decimals are still being typed.
 */
const AMOUNT =
  /^([1-9]\d{0,2}(?:([.,])\d{3})(?:\2\d{3})*|\d+)(?:([.,])(\d{0,2}))?$/;

/** Reads "20", "20,50", "1.500,50" or "1,500.50"; the sign is ignored. */
export function parseAmountInput(value: string): AmountInput {
  if (!value.trim()) return { kind: "empty" };
  const compact = value.replace(/[\s\p{Sc}]/gu, "").replace(/^[-+−]/, "");
  const match = AMOUNT.exec(compact);
  if (!match) return { kind: "invalid" };
  const [, units, thousands, decimal, fraction = ""] = match;
  if (thousands && thousands === decimal) return { kind: "invalid" };
  return {
    kind: "amount",
    cents: toCents(`${units.replace(/[.,]/g, "")}.${fraction}`),
  };
}

/** Trims the search and empties the amounts that cannot be read. */
export function usableSearch(search: MovementSearch): MovementSearch {
  const usableAmount = (value: string) =>
    parseAmountInput(value).kind === "amount" ? value.trim() : "";
  return {
    text: search.text.trim(),
    min: usableAmount(search.min),
    max: usableAmount(search.max),
  };
}

export function isSearching(search: MovementSearch): boolean {
  const { text, min, max } = usableSearch(search);
  return Boolean(text || min || max);
}

export function isSameSearch(a: MovementSearch, b: MovementSearch): boolean {
  const left = usableSearch(a);
  const right = usableSearch(b);
  return (
    left.text === right.text && left.min === right.min && left.max === right.max
  );
}

/** Text as the screen shows it: composed accents, single spaces. */
function displayText(text: string): string {
  return text.normalize("NFC").replace(/\s+/g, " ").trim();
}

/** Without accents or capitals. Keeps the length, so positions still match. */
function fold(text: string): string {
  return displayText(text)
    .split("")
    .map((char) => char.normalize("NFD").charAt(0).toLowerCase())
    .join("");
}

/** Both limits in cents, lowest first; null means no limit. */
export function amountRange(search: MovementSearch): {
  min: bigint | null;
  max: bigint | null;
} {
  const min = parseAmountInput(search.min);
  const max = parseAmountInput(search.max);
  const low = min.kind === "amount" ? min.cents : null;
  const high = max.kind === "amount" ? max.cents : null;
  return low !== null && high !== null && low > high
    ? { min: high, max: low }
    : { min: low, max: high };
}

export function matchesSearch(
  tx: Pick<StoredTransaction, "amount" | "counterparty" | "description">,
  search: MovementSearch
): boolean {
  const needle = fold(search.text);
  const matchesText =
    !needle ||
    [tx.counterparty, tx.description].some(
      (text) => text !== null && fold(text).includes(needle)
    );
  if (!matchesText) return false;

  const { min, max } = amountRange(search);
  const size = toCents(tx.amount.trim().replace(/^-/, ""));
  return (min === null || size >= min) && (max === null || size <= max);
}

/** Cuts `text` around the first match of `searchText`, for highlighting. */
export function splitMatch(
  text: string,
  searchText: string
): { before: string; match: string; after: string } {
  const shown = displayText(text);
  const needle = fold(searchText);
  const start = needle ? fold(shown).indexOf(needle) : -1;
  if (start === -1) return { before: shown, match: "", after: "" };
  const end = start + needle.length;
  return {
    before: shown.slice(0, start),
    match: shown.slice(start, end),
    after: shown.slice(end),
  };
}
