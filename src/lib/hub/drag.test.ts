import { describe, expect, it } from "vitest";

import type { Box } from "./drag";
import {
  clampOffset,
  closestBox,
  edgeScroll,
  exceedsTolerance,
  HOLD_MS,
  holdTime,
  offsetsWhileDragging,
} from "./drag";

describe("exceedsTolerance", () => {
  const start = { x: 100, y: 100 };

  it.each([
    ["10px", { x: 100, y: 110 }, false],
    ["11px", { x: 100, y: 111 }, true],
    ["8px both ways", { x: 108, y: 108 }, true],
  ])("after moving %s", (_name, now, expected) => {
    expect(exceedsTolerance(start, now)).toBe(expected);
  });
});

describe("holdTime", () => {
  it("needs a long hold to start the edit mode", () => {
    expect(holdTime("touch", false)).toBe(HOLD_MS);
    expect(holdTime("mouse", false)).toBe(HOLD_MS);
  });

  it("needs a short hold while editing, so that a swipe still scrolls", () => {
    for (const pointerType of ["touch", "pen"]) {
      const time = holdTime(pointerType, true);
      expect(time).toBeGreaterThan(0);
      expect(time).toBeLessThan(HOLD_MS);
    }
  });

  it("needs no hold with a mouse while editing", () => {
    expect(holdTime("mouse", true)).toBe(0);
  });
});

describe("closestBox", () => {
  // Two rows of three.
  const grid: Box[] = [0, 1, 2, 3, 4, 5].map((index) => ({
    left: (index % 3) * 320,
    top: Math.floor(index / 3) * 240,
    width: 300,
    height: 220,
  }));

  it("finds the box under the point", () => {
    expect(closestBox(grid, { x: 470, y: 350 })).toBe(4);
  });

  it("finds the nearest box of the last row from far below", () => {
    expect(closestBox(grid, { x: 800, y: 3000 })).toBe(5);
  });
});

describe("offsetsWhileDragging", () => {
  const rows: Box[] = [0, 66, 132].map((top) => ({
    left: 0,
    top,
    width: 358,
    height: 56,
  }));
  const still = { x: 0, y: 0 };

  it("moves the cards in between up when one goes down", () => {
    expect(offsetsWhileDragging(rows, 0, 2)).toEqual([
      still,
      { x: 0, y: -66 },
      { x: 0, y: -66 },
    ]);
  });

  it("moves the cards in between down when one goes up", () => {
    expect(offsetsWhileDragging(rows, 2, 1)).toEqual([
      still,
      { x: 0, y: 66 },
      still,
    ]);
  });

  it("moves nothing while the card is over its own place", () => {
    expect(offsetsWhileDragging(rows, 1, 1)).toEqual([still, still, still]);
  });
});

describe("edgeScroll", () => {
  const anywhere = { top: -100, bottom: 1000 };

  it("scrolls only near the top and bottom edges", () => {
    expect(edgeScroll(400, 800, anywhere)).toBe(0);
    expect(edgeScroll(60, 800, anywhere)).toBe(0);
    expect(edgeScroll(740, 800, anywhere)).toBe(0);
    expect(edgeScroll(30, 800, anywhere)).toBe(-6);
    expect(edgeScroll(770, 800, anywhere)).toBe(6);
  });

  it("has a top speed, also beyond the screen", () => {
    expect(edgeScroll(-50, 800, anywhere)).toBe(-12);
    expect(edgeScroll(900, 800, anywhere)).toBe(12);
  });

  it("does not scroll for a finger that stays still at an edge", () => {
    expect(edgeScroll(770, 800, { top: 765, bottom: 775 })).toBe(0);
    expect(edgeScroll(30, 800, { top: 25, bottom: 35 })).toBe(0);
  });

  it("does not scroll while the finger moves away from the edge", () => {
    expect(edgeScroll(750, 800, { top: 750, bottom: 790 })).toBe(0);
    expect(edgeScroll(50, 800, { top: 10, bottom: 50 })).toBe(0);
  });

  it("scrolls once the finger moves towards the edge", () => {
    expect(edgeScroll(770, 800, { top: 750, bottom: 770 })).toBe(6);
    expect(edgeScroll(30, 800, { top: 30, bottom: 50 })).toBe(-6);
  });
});

describe("clampOffset", () => {
  const rows: Box[] = [0, 66, 132].map((top) => ({
    left: 0,
    top,
    width: 358,
    height: 56,
  }));

  it("lets a card move freely among the others", () => {
    expect(clampOffset(rows, 1, { x: 5, y: -40 })).toEqual({ x: 5, y: -40 });
  });

  it("keeps a card by the list, so that the page does not grow", () => {
    expect(clampOffset(rows, 1, { x: 300, y: 900 })).toEqual({ x: 12, y: 78 });
    expect(clampOffset(rows, 1, { x: -300, y: -900 })).toEqual({
      x: -12,
      y: -78,
    });
  });
});
