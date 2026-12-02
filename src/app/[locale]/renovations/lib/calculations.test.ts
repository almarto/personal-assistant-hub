import { describe, expect, it } from "vitest";

import { RenovationPayment, RenovationTask } from "@/lib/types/renovations";

import { getEstimatedRemainingByCategory, getGroupBudgetByPayee, getTaskEffectiveCost, getTaskRemaining } from "./calculations";

const makeTask = (overrides: Partial<RenovationTask>): RenovationTask => ({
  id: "t1",
  user_id: "u1",
  name: "Floor",
  category: "material",
  status: "in_progress",
  group_id: "g1",
  estimated_cost: "7000",
  paid_so_far: "5000",
  start_date: null,
  end_date: null,
  notes: null,
  created_at: "",
  updated_at: "",
  ...overrides,
});

const makePayment = (overrides: Partial<RenovationPayment>): RenovationPayment =>
  ({
    id: "p1",
    user_id: "u1",
    task_id: "t1",
    payee: "Bauhaus",
    amount: "5000",
    payment_date: "2026-07-20",
    ...overrides,
  }) as RenovationPayment;

describe("getTaskEffectiveCost", () => {
  it("uses the estimate for an open task paid below budget", () => {
    expect(getTaskEffectiveCost(makeTask({}))).toBe(7000);
  });

  it("uses the paid amount for an open task paid above budget", () => {
    expect(getTaskEffectiveCost(makeTask({ paid_so_far: "8000" }))).toBe(8000);
  });

  it("uses the paid amount for a completed task paid below budget", () => {
    expect(getTaskEffectiveCost(makeTask({ status: "completed" }))).toBe(5000);
  });

  it("uses the paid amount for a completed task paid above budget", () => {
    expect(getTaskEffectiveCost(makeTask({ status: "completed", paid_so_far: "8000" }))).toBe(8000);
  });
});

describe("getTaskRemaining", () => {
  it("is the pending amount for an open task", () => {
    expect(getTaskRemaining(makeTask({}))).toBe(2000);
  });

  it("is zero for a completed task", () => {
    expect(getTaskRemaining(makeTask({ status: "completed" }))).toBe(0);
  });

  it("is never negative when overpaid", () => {
    expect(getTaskRemaining(makeTask({ paid_so_far: "8000" }))).toBe(0);
  });
});

describe("summary calculations", () => {
  it("excludes the unpaid budget of completed tasks from estimated remaining", () => {
    const tasks = [makeTask({ status: "completed" }), makeTask({ id: "t2", estimated_cost: "1000", paid_so_far: "0" })];
    expect(getEstimatedRemainingByCategory(tasks, "material")).toBe(1000);
  });

  it("uses the paid amount as payee budget for completed tasks", () => {
    const tasks = [makeTask({ status: "completed" })];
    const budgets = getGroupBudgetByPayee(tasks, [makePayment({})], "material");
    expect(budgets.get("Bauhaus")).toBe(5000);
  });
});
