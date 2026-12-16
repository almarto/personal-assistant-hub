import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@/i18n/routing", () => ({ Link: "a" }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/systemUI/components/PageLayout/SessionGuard", () => ({
  SessionGuard: () => "session-check",
}));
vi.mock("@/systemUI/components/PageLayout/LastPage", () => ({
  LastPage: () => "last-page",
}));

import { PageSkeleton } from "./PageSkeleton";

it("announces loading and keeps the way home", () => {
  const html = renderToStaticMarkup(createElement(PageSkeleton));
  expect(html).toContain('role="status"');
  expect(html).toContain('href="/"');
});

it("does not check the session or save the page", () => {
  const html = renderToStaticMarkup(createElement(PageSkeleton));
  expect(html).not.toContain("session-check");
  expect(html).not.toContain("last-page");
});
