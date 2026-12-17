import type { HubCardId } from "./cards";
import { HUB_CARD_IDS } from "./cards";

/**
 * A user's home page. It can include cards the user cannot open now: they are
 * not shown, but keep their place in case access returns.
 */
export interface HubLayout {
  visible: HubCardId[];
  hidden: HubCardId[];
}

const KNOWN_IDS = new Set<unknown>(HUB_CARD_IDS);

function isHubCardId(value: unknown): value is HubCardId {
  return KNOWN_IDS.has(value);
}

/** Checks a layout sent by the browser. Returns null if anything is wrong. */
export function parseLayout(value: unknown): HubLayout | null {
  if (typeof value !== "object" || value === null) return null;
  if (!("visible" in value) || !("hidden" in value)) return null;

  const { visible, hidden } = value;
  if (!Array.isArray(visible) || !visible.every(isHubCardId)) return null;
  if (!Array.isArray(hidden) || !hidden.every(isHubCardId)) return null;

  const ids = [...visible, ...hidden];
  return new Set(ids).size === ids.length ? { visible, hidden } : null;
}

/** Drops stored cards that no longer exist and adds the ones never saved. */
export function completeLayout(
  saved: { visible: string[]; hidden: string[] } | null,
  available: HubCardId[]
): HubLayout {
  const visible = new Set((saved?.visible ?? []).filter(isHubCardId));
  const hidden = new Set(
    (saved?.hidden ?? []).filter(isHubCardId).filter((id) => !visible.has(id))
  );
  const added = available.filter((id) => !visible.has(id) && !hidden.has(id));

  return { visible: [...visible, ...added], hidden: [...hidden] };
}

export function isSameLayout(a: HubLayout, b: HubLayout): boolean {
  const isSameList = (ids: HubCardId[], others: HubCardId[]) =>
    ids.length === others.length &&
    ids.every((id, index) => id === others[index]);
  return isSameList(a.visible, b.visible) && isSameList(a.hidden, b.hidden);
}

/** Moves a visible card to the place of another; the ones between shift. */
export function moveCard(
  layout: HubLayout,
  id: HubCardId,
  target: HubCardId
): HubLayout {
  const from = layout.visible.indexOf(id);
  const to = layout.visible.indexOf(target);
  if (from === -1 || to === -1 || from === to) return layout;

  const visible = layout.visible.filter((other) => other !== id);
  visible.splice(to, 0, id);
  return { ...layout, visible };
}

export function hideCard(layout: HubLayout, id: HubCardId): HubLayout {
  if (!layout.visible.includes(id)) return layout;
  return {
    visible: layout.visible.filter((other) => other !== id),
    hidden: [...layout.hidden, id],
  };
}

export function showCard(layout: HubLayout, id: HubCardId): HubLayout {
  if (!layout.hidden.includes(id)) return layout;
  return {
    visible: [...layout.visible, id],
    hidden: layout.hidden.filter((other) => other !== id),
  };
}
