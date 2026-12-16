import { beforeEach, describe, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/db", () => ({ query, pool: {} }));

import { getLastSetsByExercise } from "./training";

describe("getLastSetsByExercise", () => {
  beforeEach(() => query.mockReset());

  it("groups the sets of every exercise from a single query", async () => {
    query.mockResolvedValue({
      rows: [
        { exercise_id: "squat", set_order: 1, weight_kg: "60.00", reps: 8 },
        { exercise_id: "squat", set_order: 2, weight_kg: "65.00", reps: 6 },
        { exercise_id: "press", set_order: 1, weight_kg: null, reps: 12 },
      ],
    });

    const sets = await getLastSetsByExercise("user-1", ["squat", "press", "row"]);

    expect(sets).toEqual({
      squat: [
        { set_order: 1, weight_kg: "60.00", reps: 8 },
        { set_order: 2, weight_kg: "65.00", reps: 6 },
      ],
      press: [{ set_order: 1, weight_kg: null, reps: 12 }],
      row: [],
    });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1]).toEqual(["user-1", ["squat", "press", "row"]]);
  });

  it("skips the query when there are no exercises", async () => {
    expect(await getLastSetsByExercise("user-1", [])).toEqual({});
    expect(query).not.toHaveBeenCalled();
  });
});
