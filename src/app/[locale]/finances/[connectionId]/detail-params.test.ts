import { describe, expect, it } from "vitest";

import { EMPTY_SEARCH } from "@/lib/services/finances/search";

import type { DetailView } from "./detail-params";
import {
  detailHref,
  historyEditHref,
  historyToAdopt,
  readDetailView,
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

describe("historyEditHref", () => {
  const view: DetailView = {
    account: "a-2",
    month: "2026-11",
    history: { text: "net", min: "", max: "" },
  };

  it("stays put when the edit changes nothing that applies", () => {
    expect(
      historyEditHref("c-1", view, { text: "net ", min: "x", max: "" })
    ).toBeNull();
  });

  it("stays put outside the history", () => {
    expect(
      historyEditHref(
        "c-1",
        { ...view, history: null },
        { text: "netflix", min: "", max: "" }
      )
    ).toBeNull();
  });

  it("moves to the edited search, keeping the current account", () => {
    expect(
      historyEditHref("c-1", view, { text: "netflix", min: "", max: "" })
    ).toBe("/finances/c-1?account=a-2&month=2026-11&scope=all&q=netflix");
  });

  it("returns to the month when nothing is left to search", () => {
    expect(historyEditHref("c-1", view, EMPTY_SEARCH)).toBe(
      "/finances/c-1?account=a-2&month=2026-11"
    );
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
