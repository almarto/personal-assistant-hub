import { describe, expect, it, vi } from "vitest";

import type { HubLayout } from "./layout";
import { createLayoutSaver } from "./layout-saver";

const layout = (...visible: HubLayout["visible"]): HubLayout => ({
  visible,
  hidden: [],
});
const START = layout("babyTracker");
const FIRST = layout("schedule");
const SECOND = layout("commute");
const THIRD = layout("finances");

/** A `save` whose calls are answered by hand, in order. */
function setUp() {
  const answers: {
    resolve: (result: { success: boolean }) => void;
    reject: (error: Error) => void;
  }[] = [];
  const save = vi.fn<(layout: HubLayout) => Promise<{ success: boolean }>>(
    () =>
      new Promise((resolve, reject) => {
        answers.push({ resolve, reject });
      })
  );
  const onFailure = vi.fn();
  const requestSave = createLayoutSaver({ saved: START, save, onFailure });
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  const saved = () => save.mock.calls.map(([value]) => value);
  return { answers, onFailure, requestSave, settle, saved };
}

describe("createLayoutSaver", () => {
  it("saves a change once", async () => {
    const { answers, onFailure, requestSave, settle, saved } = setUp();
    requestSave(FIRST);
    answers[0].resolve({ success: true });
    await settle();
    expect(saved()).toEqual([FIRST]);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it("saves only the last of the changes made during a save", async () => {
    const { answers, requestSave, settle, saved } = setUp();
    requestSave(FIRST);
    requestSave(SECOND);
    requestSave(THIRD);
    expect(saved()).toEqual([FIRST]);
    answers[0].resolve({ success: true });
    await settle();
    expect(saved()).toEqual([FIRST, THIRD]);
  });

  it("returns to the last layout that was saved after a failure", async () => {
    const { answers, onFailure, requestSave, settle } = setUp();
    requestSave(FIRST);
    answers[0].resolve({ success: true });
    await settle();
    requestSave(SECOND);
    answers[1].resolve({ success: false });
    await settle();
    expect(onFailure.mock.calls).toEqual([[FIRST]]);
  });

  it("does not undo a newer change when an older save fails", async () => {
    const { answers, onFailure, requestSave, settle, saved } = setUp();
    requestSave(FIRST);
    requestSave(SECOND);
    answers[0].resolve({ success: false });
    await settle();
    expect(onFailure).not.toHaveBeenCalled();
    expect(saved()).toEqual([FIRST, SECOND]);
  });

  it("treats a lost connection as a failure and keeps working", async () => {
    const { answers, onFailure, requestSave, settle, saved } = setUp();
    requestSave(FIRST);
    answers[0].reject(new Error("offline"));
    await settle();
    expect(onFailure.mock.calls).toEqual([[START]]);
    requestSave(SECOND);
    expect(saved()).toEqual([FIRST, SECOND]);
  });
});
