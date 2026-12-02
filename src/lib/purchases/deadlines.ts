import type { PurchaseFields, PurchaseItem } from "./types";

type PurchaseDeadlineInput = Pick<PurchaseFields, "purchasedOn" | "returnDays" | "warrantyMonths">;
type ItemDeadlineInput = Pick<PurchaseItem, "returnDaysOverride" | "warrantyMonthsOverride">;

export interface ItemDeadlines {
  returnEndsOn: string | null;
  warrantyEndsOn: string | null;
}

export interface UpcomingDeadline {
  kind: "return" | "warranty";
  endsOn: string;
  daysLeft: number;
}

const MS_PER_DAY = 86_400_000;

function parseDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(isoDate: string, days: number): string {
  return formatDate(new Date(parseDate(isoDate).getTime() + days * MS_PER_DAY));
}

/** Adds months, clamping to the last day of the target month (31 Jan + 1 → 28/29 Feb). */
function addMonthsClamped(isoDate: string, months: number): string {
  const date = parseDate(isoDate);
  const targetMonthIndex = date.getUTCMonth() + months;
  const lastDayOfTarget = new Date(Date.UTC(date.getUTCFullYear(), targetMonthIndex + 1, 0)).getUTCDate();
  const day = Math.min(date.getUTCDate(), lastDayOfTarget);
  return formatDate(new Date(Date.UTC(date.getUTCFullYear(), targetMonthIndex, day)));
}

function daysBetween(fromIsoDate: string, toIsoDate: string): number {
  return Math.round((parseDate(toIsoDate).getTime() - parseDate(fromIsoDate).getTime()) / MS_PER_DAY);
}

/** Return and warranty end dates for one item; `0` or a missing value means none. */
export function computeItemDeadlines(purchase: PurchaseDeadlineInput, item: ItemDeadlineInput): ItemDeadlines {
  if (!purchase.purchasedOn) return { returnEndsOn: null, warrantyEndsOn: null };

  const returnDays = item.returnDaysOverride ?? purchase.returnDays;
  const warrantyMonths = item.warrantyMonthsOverride ?? purchase.warrantyMonths;

  return {
    returnEndsOn: returnDays ? addDays(purchase.purchasedOn, returnDays) : null,
    warrantyEndsOn: warrantyMonths ? addMonthsClamped(purchase.purchasedOn, warrantyMonths) : null,
  };
}

/** The soonest deadline ending today or later across the purchase's items (or the purchase itself). */
export function nearestUpcomingDeadline(
  purchase: PurchaseDeadlineInput,
  items: ItemDeadlineInput[],
  today: string
): UpcomingDeadline | null {
  const sources: ItemDeadlineInput[] =
    items.length > 0 ? items : [{ returnDaysOverride: null, warrantyMonthsOverride: null }];

  let nearest: UpcomingDeadline | null = null;
  for (const item of sources) {
    const { returnEndsOn, warrantyEndsOn } = computeItemDeadlines(purchase, item);
    const candidates: [UpcomingDeadline["kind"], string | null][] = [
      ["return", returnEndsOn],
      ["warranty", warrantyEndsOn],
    ];
    for (const [kind, endsOn] of candidates) {
      if (!endsOn || endsOn < today) continue;
      if (!nearest || endsOn < nearest.endsOn) {
        nearest = { kind, endsOn, daysLeft: daysBetween(today, endsOn) };
      }
    }
  }
  return nearest;
}
