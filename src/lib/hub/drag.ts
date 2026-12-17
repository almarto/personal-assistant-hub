export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** How long a press lasts to start the edit mode. */
export const HOLD_MS = 500;

/** How long a touch lasts to pick up a card in the edit mode. */
const PICK_UP_MS = 200;

const TOLERANCE_PX = 10;
const EDGE_PX = 60;
const MAX_SCROLL_PX = 12;
const OVERSHOOT_PX = 12;

/** Whether a press moved too far to still be a tap or a hold. */
export function exceedsTolerance(start: Point, now: Point): boolean {
  return Math.hypot(now.x - start.x, now.y - start.y) > TOLERANCE_PX;
}

/**
 * How long to hold a card before it can be dragged. While editing, a touch
 * still needs a short hold, because a quick swipe scrolls the page.
 */
export function holdTime(pointerType: string, isEditing: boolean): number {
  if (!isEditing) return HOLD_MS;
  return pointerType === "mouse" ? 0 : PICK_UP_MS;
}

/** The index of the box whose centre is nearest to the point. */
export function closestBox(boxes: Box[], point: Point): number {
  const distances = boxes.map(({ left, top, width, height }) =>
    Math.hypot(left + width / 2 - point.x, top + height / 2 - point.y)
  );
  return distances.indexOf(Math.min(...distances));
}

/**
 * How far each card moves from its box while the card at `from` is held over
 * the place at `to`. The held card gets no offset: it follows the finger.
 */
export function offsetsWhileDragging(
  boxes: Box[],
  from: number,
  to: number
): Point[] {
  return boxes.map((box, index) => {
    let place = index;
    if (index > from && index <= to) place = index - 1;
    if (index < from && index >= to) place = index + 1;
    return { x: boxes[place].left - box.left, y: boxes[place].top - box.top };
  });
}

/** The highest and lowest points of the screen a finger has been at. */
export interface Reach {
  top: number;
  bottom: number;
}

/**
 * Pixels to scroll per frame when a card is held near the screen's edge. Only
 * once the finger has moved towards that edge: a card can be there already
 * when it is picked up.
 */
export function edgeScroll(
  y: number,
  viewportHeight: number,
  reach: Reach
): number {
  const movedUp = reach.bottom - y > TOLERANCE_PX;
  const movedDown = y - reach.top > TOLERANCE_PX;
  const intoTop = movedUp ? Math.max(0, EDGE_PX - y) : 0;
  const intoBottom = movedDown
    ? Math.max(0, y - (viewportHeight - EDGE_PX))
    : 0;
  const speed = ((intoBottom - intoTop) / EDGE_PX) * MAX_SCROLL_PX;
  return Math.max(-MAX_SCROLL_PX, Math.min(MAX_SCROLL_PX, speed));
}

/**
 * Keeps a held card next to the list. Beyond it, the card would make the page
 * longer, and holding it at the bottom edge would scroll forever.
 */
export function clampOffset(boxes: Box[], from: number, offset: Point): Point {
  const clamp = (value: number, start: number, places: number[]) =>
    Math.min(
      Math.max(value, Math.min(...places) - start - OVERSHOOT_PX),
      Math.max(...places) - start + OVERSHOOT_PX
    );

  return {
    x: clamp(offset.x, boxes[from].left, boxes.map(({ left }) => left)),
    y: clamp(offset.y, boxes[from].top, boxes.map(({ top }) => top)),
  };
}
