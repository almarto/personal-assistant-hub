import { describe, expect, it } from "vitest";

import { EMPTY_SEARCH } from "@/lib/services/finances/search";

import type { DetailView } from "./detail-params";
import {
  detailHref,
  historyEdit,
  historyToAdopt,
  readDetailView,
  switchAccount,
} from "./detail-params";

describe("detailHref", () => {
  it("leaves out what is not set", () => {
    expect(
      detailHref("c-1", { account: null, month: null, history: null })
    ).toBe("/finances/c-1");
  });

  it("carries the account, the month and the history search", () => {
    expect(
      detailHref("c-1", {
        account: "a-1",
        month: "2026-11",
        history: { text: "café & co", min: "20", max: "" },
      })
    ).toBe(
      "/finances/c-1?account=a-1&month=2026-11&scope=all&q=caf%C3%A9+%26+co&min=20"
    );
  });
});

describe("readDetailView", () => {
  it("reads back what detailHref writes", () => {
    const view: DetailView = {
      account: "a-1",
      month: "2026-11",
      history: { text: "café & co", min: "1.500,50", max: "" },
    };
    const url = new URL(detailHref("c-1", view), "https://example.com");

    expect(readDetailView(Object.fromEntries(url.searchParams))).toEqual(view);
  });

  it("uses the first of a repeated parameter and drops unreadable amounts", () => {
    expect(
      readDetailView({ scope: "all", q: ["a", "b"], min: "abc" }).history
    ).toEqual({ text: "a", min: "", max: "" });
  });

  it.each([
    [{ scope: "all", min: "abc" }],
    [{ scope: "all" }],
    [{ q: "netflix" }],
    [{ scope: "month", q: "netflix" }],
  ])("has no history search for %j", (params) => {
    expect(readDetailView(params).history).toBeNull();
  });
});

describe("historyEdit", () => {
  const view: DetailView = {
    account: "a-2",
    month: "2026-11",
    history: { text: "net", min: "", max: "" },
  };
  const netflix = { text: "netflix", min: "", max: "" };
  const netflixHref =
    "/finances/c-1?account=a-2&month=2026-11&scope=all&q=netflix";

  it("stays put when the edit changes nothing that applies", () => {
    expect(
      historyEdit("c-1", view, view, { text: "net ", min: "x", max: "" })
    ).toBeNull();
  });

  it("stays put outside the history", () => {
    const month = { ...view, history: null };
    expect(historyEdit("c-1", month, month, netflix)).toBeNull();
  });

  it.each([EMPTY_SEARCH, { text: " ", min: "abc", max: "" }])(
    "stays in the history while there is nothing to search: %j",
    (search) => {
      expect(historyEdit("c-1", view, view, search)).toBeNull();
    }
  );

  it("replaces the search on screen, keeping the current account", () => {
    expect(historyEdit("c-1", view, view, netflix)).toEqual({
      href: netflixHref,
      method: "replace",
    });
  });

  it.each([
    ["the month", { ...view, history: null }],
    ["another account", { ...view, account: "a-1" }],
    ["another month", { ...view, month: "2026-10" }],
  ])("keeps %s in the browser history while it is on screen", (_, shown) => {
    expect(historyEdit("c-1", shown, view, netflix)).toEqual({
      href: netflixHref,
      method: "push",
    });
  });
});

describe("switchAccount", () => {
  const history = { text: "netflix", min: "", max: "" };
  const view: DetailView = { account: null, month: "2026-11", history };

  it("takes what is typed along in the history", () => {
    const typed = { ...history, text: "amazon" };
    expect(switchAccount(view, "a-1", typed)).toEqual({
      ...view,
      account: "a-1",
      history: typed,
    });
  });

  it("keeps the history search while the box is empty", () => {
    expect(switchAccount(view, "a-1", EMPTY_SEARCH)).toEqual({
      ...view,
      account: "a-1",
    });
  });

  it("stays on the month outside the history", () => {
    const month = { ...view, history: null };
    expect(switchAccount(month, "a-1", history)).toEqual({
      ...month,
      account: "a-1",
    });
  });
});

describe("historyToAdopt", () => {
  const month: DetailView = { account: null, month: "2026-11", history: null };
  const netflix = { text: "netflix", min: "", max: "" };

  it("takes the search of a history page reached with Back", () => {
    expect(historyToAdopt(month, { ...month, history: netflix })).toEqual(
      netflix
    );
  });

  it("keeps what is typed when our own navigation arrives", () => {
    const requested = { ...month, history: { ...netflix, text: "netflix " } };
    expect(
      historyToAdopt(requested, { ...month, history: netflix })
    ).toBeNull();
  });

  it("keeps what is typed when returning to the month", () => {
    expect(historyToAdopt({ ...month, history: netflix }, month)).toBeNull();
  });
});
