"use client";

import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { HubCardId } from "@/lib/hub/cards";
import type { Box, Point, Reach } from "@/lib/hub/drag";
import {
  clampOffset,
  closestBox,
  edgeScroll,
  exceedsTolerance,
  holdTime,
  offsetsWhileDragging,
} from "@/lib/hub/drag";
import type { HubLayout } from "@/lib/hub/layout";

export interface DragState {
  id: HubCardId;
  /** How far each card of the list is from its place. */
  offsets: Point[];
}

interface CardDragOptions {
  /** The layout on screen. A change to it ends the press. */
  layout: HubLayout | null;
  isEditing: boolean;
  /** A card was held long enough to start the edit mode. */
  onHold: () => void;
  onDrop: (id: HubCardId, target: HubCardId) => void;
}

interface CardDrag {
  drag: DragState | null;
  listRef: RefObject<HTMLUListElement | null>;
  onPointerDown: (id: HubCardId, event: ReactPointerEvent) => void;
  /** Whether a card is being pressed now. */
  isPressed: () => boolean;
}

/**
 * Holding and dragging cards, with touch or mouse. The order of the elements
 * does not change until the drop, because moving the touched element in the
 * page can end the touch.
 */
export function useCardDrag({
  layout,
  isEditing,
  onHold,
  onDrop,
}: CardDragOptions): CardDrag {
  const listRef = useRef<HTMLUListElement>(null);
  const endPress = useRef<(() => void) | null>(null);
  const isDragging = useRef(false);
  const [drag, setDrag] = useState<DragState | null>(null);

  useEffect(() => {
    const list = listRef.current;
    // Stops the page from scrolling under a held card. React's own touch
    // listeners are passive, so they cannot do it.
    const keepPageStill = (event: TouchEvent) => {
      if (isDragging.current && event.cancelable) event.preventDefault();
    };
    list?.addEventListener("touchmove", keepPageStill, { passive: false });
    return () => {
      list?.removeEventListener("touchmove", keepPageStill);
      endPress.current?.();
    };
  }, []);

  // A press remembers the cards as they were when it started. If they change,
  // such as after a failed save, dropping the card would bring them back.
  useLayoutEffect(() => () => endPress.current?.(), [layout]);

  const onPointerDown = (id: HubCardId, event: ReactPointerEvent) => {
    const list = listRef.current;
    if (!list || endPress.current || event.button !== 0) return;

    const { pointerId } = event;
    const listeners = new AbortController();
    const start: Point = { x: event.clientX, y: event.clientY };
    const startScroll: Point = { x: window.scrollX, y: window.scrollY };
    const reach: Reach = { top: start.y, bottom: start.y };
    const holdMs = holdTime(event.pointerType, isEditing);
    let finger = start;
    let boxes: Box[] = [];
    let ids: HubCardId[] = [];
    let from = 0;
    let to = 0;
    let holdTimer = 0;
    let scrollFrame = 0;

    const end = () => {
      listeners.abort();
      window.clearTimeout(holdTimer);
      window.cancelAnimationFrame(scrollFrame);
      endPress.current = null;
      isDragging.current = false;
      setDrag(null);
    };

    const follow = () => {
      const held = clampOffset(boxes, from, {
        x: finger.x - start.x + window.scrollX - startScroll.x,
        y: finger.y - start.y + window.scrollY - startScroll.y,
      });
      const box = boxes[from];
      to = closestBox(boxes, {
        x: box.left + held.x + box.width / 2,
        y: box.top + held.y + box.height / 2,
      });
      const offsets = offsetsWhileDragging(boxes, from, to);
      offsets[from] = held;
      setDrag({ id, offsets });
    };

    const scrollAtEdges = () => {
      const speed = edgeScroll(finger.y, window.innerHeight, reach);
      if (speed !== 0) {
        window.scrollBy(0, speed);
        follow();
      }
      scrollFrame = window.requestAnimationFrame(scrollAtEdges);
    };

    const startDrag = () => {
      const items = [...list.children].filter(
        (item): item is HTMLElement => item instanceof HTMLElement
      );
      ids = items.map((item) => item.dataset.card as HubCardId);
      // Places in the page, not the screen, so that scrolling keeps them valid.
      boxes = items.map((item) => {
        const { left, top, width, height } = item.getBoundingClientRect();
        return {
          left: left + window.scrollX,
          top: top + window.scrollY,
          width,
          height,
        };
      });
      from = ids.indexOf(id);
      isDragging.current = true;
      follow();
      scrollFrame = window.requestAnimationFrame(scrollAtEdges);
    };

    const handleMove = (moved: PointerEvent) => {
      if (moved.pointerId !== pointerId) return;
      finger = { x: moved.clientX, y: moved.clientY };
      reach.top = Math.min(reach.top, finger.y);
      reach.bottom = Math.max(reach.bottom, finger.y);
      if (isDragging.current) {
        follow();
      } else if (exceedsTolerance(start, finger)) {
        if (holdMs === 0) startDrag();
        else end();
      }
    };

    const handleUp = (released: PointerEvent) => {
      if (released.pointerId !== pointerId) return;
      const wasMoved = isDragging.current && to !== from;
      end();
      if (wasMoved) onDrop(id, ids[to]);
    };

    const options = { signal: listeners.signal };
    window.addEventListener("pointermove", handleMove, options);
    window.addEventListener("pointerup", handleUp, options);
    window.addEventListener("pointercancel", end, options);
    window.addEventListener("blur", end, options);
    window.addEventListener(
      "pointerdown",
      (other) => {
        if (other.pointerId !== pointerId) end();
      },
      options
    );
    window.addEventListener(
      "keydown",
      ({ key }) => {
        if (key === "Escape") end();
      },
      options
    );
    endPress.current = end;

    if (holdMs > 0) {
      holdTimer = window.setTimeout(() => {
        startDrag();
        if (!isEditing) onHold();
      }, holdMs);
    }
  };

  return {
    drag,
    listRef,
    onPointerDown,
    isPressed: () => endPress.current !== null,
  };
}
