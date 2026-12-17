import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/routing", () => ({ Link: "a" }));
vi.mock("@/app/actions/hub", () => ({ saveHubLayoutAction: vi.fn() }));

import { HUB_CARD_IDS } from "@/lib/hub/cards";

import en from "../../../../messages/en.json";
import es from "../../../../messages/es.json";
import { HubCard } from "./HubCard";
import { HubCards } from "./HubCards";

function render(children: ReactElement): string {
  return renderToStaticMarkup(
    // createElement's typings only accept the provider's required children as
    // a prop; tests are .ts (no JSX), so there is no other way to pass them.
    // eslint-disable-next-line react/no-children-prop
    createElement(NextIntlClientProvider, { locale: "en", messages: en, children })
  );
}

const addresses = (html: string) =>
  [...html.matchAll(/href="([^"]+)"/g)].map(([, address]) => address);

describe("HubCards", () => {
  it("shows the visible cards in the user's order", () => {
    const html = render(
      createElement(HubCards, {
        initialLayout: {
          visible: ["commute", "finances", "babyTracker"],
          hidden: ["schedule"],
        },
        // No access to finances now.
        available: ["babyTracker", "schedule", "commute"],
      })
    );
    expect(addresses(html)).toEqual(["/commute", "/baby"]);
  });

  it("has only a quiet Edit button outside edit mode", () => {
    const html = render(
      createElement(HubCards, {
        initialLayout: { visible: ["commute"], hidden: ["schedule"] },
        available: ["schedule", "commute"],
      })
    );
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain(">Edit</button>");
    expect(html).not.toContain("Weekly Schedule");
  });

  it("explains an empty page when every card is hidden", () => {
    const html = render(
      createElement(HubCards, {
        initialLayout: { visible: [], hidden: ["schedule"] },
        available: ["schedule"],
      })
    );
    expect(html).toContain("You have hidden every app.");
  });
});

describe("HubCards without the user's layout", () => {
  const html = () =>
    render(
      createElement(HubCards, {
        initialLayout: null,
        available: ["schedule", "commute"],
      })
    );

  it("still opens every app, and says the order is missing", () => {
    expect(addresses(html())).toEqual(["/schedule", "/commute"]);
    expect(html()).toContain(en.HomePage.loadError);
  });

  it("cannot be edited, so that the saved layout is not replaced", () => {
    expect(html()).not.toContain("<button");
  });
});

describe("HubCard", () => {
  const props = { id: "commute", isEditing: true, onToggle: () => undefined } as const;

  it("names the app in the button that hides or shows it", () => {
    expect(render(createElement(HubCard, { ...props, isHidden: false }))).toContain(
      'aria-label="Hide Commute Routes"'
    );
    expect(render(createElement(HubCard, { ...props, isHidden: true }))).toContain(
      'aria-label="Show Commute Routes"'
    );
  });

  it("does not open a hidden app from the edit mode", () => {
    const html = render(createElement(HubCard, { ...props, isHidden: true }));
    expect(addresses(html)).toEqual([]);
  });
});

describe("card texts", () => {
  it.each(HUB_CARD_IDS)("has a title and a description for %s", (id) => {
    for (const messages of [en, es]) {
      expect(messages.Launcher[id].title).toBeTruthy();
      expect(messages.Launcher[id].description).toBeTruthy();
    }
  });
});
