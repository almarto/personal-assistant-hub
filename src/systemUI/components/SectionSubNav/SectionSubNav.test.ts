import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));

vi.mock("@/i18n/routing", () => ({ Link: "a", usePathname }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

import { SectionSubNav } from "./SectionSubNav";

const TABS = [
  { label: "Comer", href: "/wellness/eating", icon: null },
  { label: "Entreno", href: "/wellness/training", icon: null },
];

function renderAt(pathname: string) {
  usePathname.mockReturnValue(pathname);
  return renderToStaticMarkup(createElement(SectionSubNav, { tabs: TABS }));
}

/** The addresses marked as the current page. */
function currentLinks(html: string) {
  return (html.match(/<a [^>]*>/g) ?? [])
    .filter((link) => link.includes('aria-current="page"'))
    .map((link) => link.match(/href="([^"]*)"/)?.[1]);
}

describe("SectionSubNav", () => {
  beforeEach(() => usePathname.mockReset());

  it("marks the section of a nested page", () => {
    const html = renderAt("/wellness/eating/monday/meal/1");
    expect(currentLinks(html)).toEqual(["/wellness/eating"]);
  });

  it("does not mark a section that only shares a prefix", () => {
    expect(currentLinks(renderAt("/wellness/eating-out"))).toEqual([]);
  });

  it("renders every tab in the top tabs and the bottom bar", () => {
    const html = renderAt("/wellness/eating");
    for (const { href } of TABS) {
      expect(html.split(`href="${href}"`)).toHaveLength(3);
    }
  });
});
