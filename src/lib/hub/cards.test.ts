import { describe, expect, it } from "vitest";

import { APP_ROLE } from "@/lib/types/roles";

import { availableCards } from "./cards";

const FOR_EVERYONE = [
  "babyTracker",
  "schedule",
  "inventory",
  "renovations",
  "commute",
];

const base = { isAdmin: false, appRoles: [], hasWellnessFamily: false };

describe("availableCards", () => {
  it("gives a user with no roles the apps open to everyone", () => {
    expect(availableCards(base)).toEqual(FOR_EVERYONE);
  });

  it("adds wellness to members of a family", () => {
    expect(availableCards({ ...base, hasWellnessFamily: true })).toEqual([
      ...FOR_EVERYONE,
      "wellness",
    ]);
  });

  it.each([
    [APP_ROLE.PURCHASES, "purchases"],
    [APP_ROLE.TRIP_PLANNER, "tripPlanner"],
    [APP_ROLE.FINANCES, "finances"],
  ])("adds the app of the %s role", (role, card) => {
    expect(availableCards({ ...base, appRoles: [role] })).toEqual([
      ...FOR_EVERYONE,
      card,
    ]);
  });

  it("gives an admin every app except wellness, which needs a family", () => {
    expect(availableCards({ ...base, isAdmin: true })).toEqual([
      ...FOR_EVERYONE,
      "purchases",
      "tripPlanner",
      "finances",
    ]);
  });
});
