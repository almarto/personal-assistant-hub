import type { AppRole } from "@/lib/types/roles";
import { APP_ROLE } from "@/lib/types/roles";

/** The apps on the home page, in their default order. */
export const HUB_CARD_IDS = [
  "babyTracker",
  "schedule",
  "inventory",
  "renovations",
  "commute",
  "wellness",
  "purchases",
  "tripPlanner",
  "finances",
] as const;

export type HubCardId = (typeof HUB_CARD_IDS)[number];

interface HubUser {
  isAdmin: boolean;
  appRoles: AppRole[];
  hasWellnessFamily: boolean;
}

/** The cards of the apps the user can open. */
export function availableCards({
  isAdmin,
  appRoles,
  hasWellnessFamily,
}: HubUser): HubCardId[] {
  const hasRole = (role: AppRole) => isAdmin || appRoles.includes(role);
  const restricted: Partial<Record<HubCardId, boolean>> = {
    wellness: hasWellnessFamily,
    purchases: hasRole(APP_ROLE.PURCHASES),
    tripPlanner: hasRole(APP_ROLE.TRIP_PLANNER),
    finances: hasRole(APP_ROLE.FINANCES),
  };

  return HUB_CARD_IDS.filter((id) => restricted[id] ?? true);
}
