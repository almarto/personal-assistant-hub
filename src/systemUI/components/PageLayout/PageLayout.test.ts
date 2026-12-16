import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/routing", () => ({ Link: "a" }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/systemUI/components/Navigation/Navigation", () => ({
  default: () => null,
}));
vi.mock("./SessionGuard", () => ({ SessionGuard: () => null }));
vi.mock("./LastPage", () => ({ LastPage: () => null }));

import { PageLayout } from "./PageLayout";

describe("PageLayout", () => {
  it("links home with an accessible name", () => {
    const html = renderToStaticMarkup(PageLayout({ children: null }));
    const link = html.match(/<a [^>]*href="\/"[^>]*>/)?.[0];
    expect(link).toContain('aria-label="home"');
  });

  it("has no home link on the hub", () => {
    const html = renderToStaticMarkup(
      PageLayout({ children: null, showLogo: false, headerContent: "Hola" })
    );
    expect(html).toContain("Hola");
    expect(html).not.toContain('href="/"');
  });
});
