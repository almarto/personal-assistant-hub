import { NextIntlClientProvider } from "next-intl";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import messages from "../../../../messages/en.json";
import type { DangerConfirmOptions } from "./confirmation";
import { isConfirmationMatch } from "./confirmation";
import { DangerConfirmDialog } from "./DangerConfirmDialog";
import { useDangerConfirm } from "./DangerConfirmProvider";

function render(options: DangerConfirmOptions): string {
  return renderToStaticMarkup(
    // createElement's typings only accept the provider's required children as
    // a prop; tests are .ts (no JSX), so there is no other way to pass them.
    // eslint-disable-next-line react/no-children-prop
    createElement(NextIntlClientProvider, {
      locale: "en",
      messages,
      children: createElement(DangerConfirmDialog, {
        options,
        onCancel: () => undefined,
        onConfirm: () => undefined,
      }),
    })
  );
}

function confirmButton(html: string): string {
  const match = html.match(/<button type="submit"[^>]*>/);
  if (!match) throw new Error("No confirm button rendered");
  return match[0];
}

describe("isConfirmationMatch", () => {
  it("passes when no confirmation text is required", () => {
    expect(isConfirmationMatch("", undefined)).toBe(true);
  });

  it("requires the exact text, ignoring surrounding spaces", () => {
    expect(isConfirmationMatch("  borrar BBVA ", "borrar BBVA")).toBe(true);
    expect(isConfirmationMatch("borrar bbva", "borrar BBVA")).toBe(false);
    expect(isConfirmationMatch("", "borrar BBVA")).toBe(false);
  });
});

describe("DangerConfirmDialog", () => {
  it("labels the dialog with its title and shows the shared buttons", () => {
    const html = render({ title: "Delete this trip?" });

    expect(html).toMatch(/<dialog aria-labelledby="([^"]+)"/);
    const [, titleId] = html.match(/aria-labelledby="([^"]+)"/) ?? [];
    expect(html).toContain(`<h2 id="${titleId}"`);
    expect(html).toContain("Delete this trip?");
    expect(html).toContain(">Cancel</button>");
    expect(html).toContain(">Delete</button>");
  });

  it("enables the confirm button when no typing is required", () => {
    expect(confirmButton(render({ title: "Delete?" }))).not.toContain(
      "disabled"
    );
  });

  it("disables the confirm button until the confirmation text is typed", () => {
    const html = render({
      title: "Delete BBVA's data",
      confirmLabel: "Delete forever",
      confirmationText: "borrar BBVA",
    });

    expect(confirmButton(html)).toContain('disabled=""');
    expect(html).toContain("Delete forever");
    expect(html).toContain("<code");
    expect(html).toContain("borrar BBVA</code>");
    expect(html).toMatch(/<label for="([^"]+)"[\s\S]*<input id="\1"/);
  });

  it("puts the description in the can't-be-undone callout when irreversible", () => {
    const html = render({
      title: "Delete BBVA's data",
      description: "Its 4 accounts will be deleted.",
      irreversible: true,
    });

    expect(html).toContain(
      "<strong>This action can&#x27;t be undone.</strong> Its 4 accounts will be deleted."
    );
  });

  it("lists the consequences", () => {
    const html = render({
      title: "Disconnect BBVA",
      consequences: ["No more syncs.", "Movements are kept."],
    });

    expect(html).toContain(
      "<li>No more syncs.</li><li>Movements are kept.</li>"
    );
  });
});

describe("useDangerConfirm", () => {
  it("fails loudly outside the provider", () => {
    function Consumer() {
      useDangerConfirm();
      return null;
    }

    expect(() => renderToStaticMarkup(createElement(Consumer))).toThrow(
      /DangerConfirmProvider/
    );
  });
});
