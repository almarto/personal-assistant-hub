import { describe, expect, it } from "vitest";

import type { HubLayout } from "./layout";
import {
  completeLayout,
  hideCard,
  moveCard,
  parseLayout,
  showCard,
} from "./layout";

describe("completeLayout", () => {
  it("shows every available card when nothing is saved", () => {
    expect(completeLayout(null, ["babyTracker", "schedule"])).toEqual({
      visible: ["babyTracker", "schedule"],
      hidden: [],
    });
  });

  it("puts new cards after the visible ones and keeps hidden ones hidden", () => {
    const saved = { visible: ["schedule"], hidden: ["babyTracker"] };
    expect(
      completeLayout(saved, ["babyTracker", "schedule", "commute"])
    ).toEqual({ visible: ["schedule", "commute"], hidden: ["babyTracker"] });
  });

  it("keeps the place of a saved card the user cannot open now", () => {
    const saved = { visible: ["finances", "schedule"], hidden: ["purchases"] };
    expect(completeLayout(saved, ["schedule"])).toEqual(saved);
  });

  it("drops unknown and repeated cards", () => {
    const saved = {
      visible: ["schedule", "retired", "schedule"],
      hidden: ["schedule", "commute", "commute"],
    };
    expect(completeLayout(saved, ["schedule", "commute"])).toEqual({
      visible: ["schedule"],
      hidden: ["commute"],
    });
  });
});

describe("moveCard", () => {
  const layout: HubLayout = {
    visible: ["babyTracker", "schedule", "inventory", "commute"],
    hidden: ["finances"],
  };

  it("moves a card forward to the place of another", () => {
    expect(moveCard(layout, "babyTracker", "inventory").visible).toEqual([
      "schedule",
      "inventory",
      "babyTracker",
      "commute",
    ]);
  });

  it("moves a card back to the place of another", () => {
    expect(moveCard(layout, "commute", "schedule").visible).toEqual([
      "babyTracker",
      "commute",
      "schedule",
      "inventory",
    ]);
  });

  it("changes nothing for the same card or a hidden one", () => {
    expect(moveCard(layout, "schedule", "schedule")).toEqual(layout);
    expect(moveCard(layout, "finances", "schedule")).toEqual(layout);
    expect(moveCard(layout, "schedule", "finances")).toEqual(layout);
  });
});

describe("hideCard and showCard", () => {
  const layout: HubLayout = {
    visible: ["babyTracker", "schedule"],
    hidden: ["commute"],
  };

  it("hides a card after the ones already hidden", () => {
    const hidden = hideCard(layout, "babyTracker");
    expect(hidden).toEqual({
      visible: ["schedule"],
      hidden: ["commute", "babyTracker"],
    });
    expect(hideCard(hidden, "babyTracker")).toEqual(hidden);
  });

  it("shows a card after the visible ones", () => {
    const shown = showCard(layout, "commute");
    expect(shown).toEqual({
      visible: ["babyTracker", "schedule", "commute"],
      hidden: [],
    });
    expect(showCard(shown, "commute")).toEqual(shown);
  });
});

describe("parseLayout", () => {
  it("accepts a valid layout and keeps only its two lists", () => {
    expect(
      parseLayout({ visible: ["schedule"], hidden: ["commute"], extra: 1 })
    ).toEqual({ visible: ["schedule"], hidden: ["commute"] });
  });

  it.each([
    ["null", null],
    ["text", "schedule"],
    ["a missing list", { visible: ["schedule"] }],
    ["an id that is not text", { visible: [1], hidden: [] }],
    ["an unknown card", { visible: ["retired"], hidden: [] }],
    ["a repeat", { visible: ["schedule", "schedule"], hidden: [] }],
    ["a card in both lists", { visible: ["schedule"], hidden: ["schedule"] }],
  ])("rejects %s", (_name, value) => {
    expect(parseLayout(value)).toBeNull();
  });
});
