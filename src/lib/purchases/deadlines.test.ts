import { describe, expect, it } from "vitest";

import { computeItemDeadlines, nearestUpcomingDeadline } from "./deadlines";

const noOverrides = { returnDaysOverride: null, warrantyMonthsOverride: null };

describe("computeItemDeadlines", () => {
  it("inherits the purchase return days and warranty months", () => {
    expect(
      computeItemDeadlines({ purchasedOn: "2026-11-20", returnDays: 30, warrantyMonths: 36 }, noOverrides)
    ).toEqual({ returnEndsOn: "2026-12-20", warrantyEndsOn: "2029-11-20" });
  });

  it("clamps month arithmetic to the last day of a short month", () => {
    expect(
      computeItemDeadlines({ purchasedOn: "2026-01-31", returnDays: 100, warrantyMonths: 1 }, noOverrides)
        .warrantyEndsOn
    ).toBe("2026-02-28");
  });

  it("treats 0 return days as no return window and handles leap years", () => {
    expect(
      computeItemDeadlines({ purchasedOn: "2028-01-31", returnDays: 0, warrantyMonths: 1 }, noOverrides)
    ).toEqual({ returnEndsOn: null, warrantyEndsOn: "2028-02-29" });
  });

  it("lets item overrides win over the purchase values", () => {
    expect(
      computeItemDeadlines(
        { purchasedOn: "2026-11-20", returnDays: 30, warrantyMonths: 36 },
        { returnDaysOverride: 0, warrantyMonthsOverride: 60 }
      )
    ).toEqual({ returnEndsOn: null, warrantyEndsOn: "2031-11-20" });
  });

  it("returns no dates while the purchase date is unknown", () => {
    expect(
      computeItemDeadlines({ purchasedOn: null, returnDays: 30, warrantyMonths: 36 }, noOverrides)
    ).toEqual({ returnEndsOn: null, warrantyEndsOn: null });
  });

  it("returns no return date while the return days are not set", () => {
    expect(
      computeItemDeadlines({ purchasedOn: "2026-11-20", returnDays: null, warrantyMonths: 0 }, noOverrides)
    ).toEqual({ returnEndsOn: null, warrantyEndsOn: null });
  });

  it("adds return days across a year boundary", () => {
    expect(
      computeItemDeadlines({ purchasedOn: "2026-11-14", returnDays: 100, warrantyMonths: 0 }, noOverrides)
        .returnEndsOn
    ).toBe("2027-02-22");
  });
});

describe("nearestUpcomingDeadline", () => {
  const purchase = { purchasedOn: "2026-11-14", returnDays: 100, warrantyMonths: 36 };

  it("returns the soonest future deadline across items", () => {
    expect(
      nearestUpcomingDeadline(
        purchase,
        [noOverrides, { returnDaysOverride: 10, warrantyMonthsOverride: null }],
        "2026-11-20"
      )
    ).toEqual({ kind: "return", endsOn: "2026-11-24", daysLeft: 4 });
  });

  it("skips deadlines already past and falls back to the warranty", () => {
    expect(nearestUpcomingDeadline(purchase, [noOverrides], "2027-03-01")).toEqual({
      kind: "warranty",
      endsOn: "2029-11-14",
      daysLeft: 989,
    });
  });

  it("counts a deadline ending today as upcoming with 0 days left", () => {
    expect(nearestUpcomingDeadline(purchase, [noOverrides], "2027-02-22")).toEqual({
      kind: "return",
      endsOn: "2027-02-22",
      daysLeft: 0,
    });
  });

  it("uses the purchase values when there are no items", () => {
    expect(nearestUpcomingDeadline(purchase, [], "2026-11-28")).toEqual({
      kind: "return",
      endsOn: "2027-02-22",
      daysLeft: 86,
    });
  });

  it("returns null when every deadline is past or none", () => {
    expect(
      nearestUpcomingDeadline({ purchasedOn: "2020-01-01", returnDays: 30, warrantyMonths: 36 }, [noOverrides], "2026-11-28")
    ).toBeNull();
    expect(
      nearestUpcomingDeadline({ purchasedOn: "2026-11-01", returnDays: 0, warrantyMonths: 0 }, [], "2026-11-28")
    ).toBeNull();
  });
});
