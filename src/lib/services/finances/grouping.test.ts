import { describe, expect, it } from "vitest";

import { groupByDay, groupByMonth } from "./grouping";
import type { StoredTransaction } from "./transactions";

function tx(
  id: string,
  bookingDate: string | null,
  amount = "-1.00"
): StoredTransaction {
  return {
    id,
    accountId: "a-1",
    status: "booked",
    amount,
    currency: "EUR",
    bookingDate,
    valueDate: null,
    transactionDate: null,
    counterparty: null,
    description: null,
  };
}

describe("groupByDay", () => {
  it("groups by day, newest first, with day totals", () => {
    const days = groupByDay([
      tx("t1", "2026-11-02", "-1.10"),
      tx("t2", "2026-11-05", "20.00"),
      tx("t3", "2026-11-02", "-0.20"),
    ]);

    expect(
      days.map((day) => ({
        date: day.date,
        total: day.total,
        ids: day.transactions.map((t) => t.id),
      }))
    ).toEqual([
      {
        date: "2026-11-05",
        total: [{ amount: "20.00", currency: "EUR" }],
        ids: ["t2"],
      },
      {
        date: "2026-11-02",
        total: [{ amount: "-1.30", currency: "EUR" }],
        ids: ["t1", "t3"],
      },
    ]);
  });
});

describe("groupByMonth", () => {
  it("groups by month, newest first, keeping the order within each", () => {
    const months = groupByMonth([
      tx("t1", "2026-10-27"),
      tx("t2", "2026-11-02"),
      tx("t3", "2026-10-03"),
    ]);

    expect(
      months.map((month) => [month.month, month.transactions.map((t) => t.id)])
    ).toEqual([
      ["2026-11", ["t2"]],
      ["2026-10", ["t1", "t3"]],
    ]);
  });

  it("files movements without a date last, under an empty month", () => {
    const months = groupByMonth([tx("t1", null), tx("t2", "2026-11-02")]);

    expect(months.map((month) => month.month)).toEqual(["2026-11", ""]);
  });
});
