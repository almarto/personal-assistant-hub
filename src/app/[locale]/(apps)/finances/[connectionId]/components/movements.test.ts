import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/routing", () => ({
  Link: "a",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import { EMPTY_SEARCH } from "@/lib/services/finances/search";
import type { StoredTransaction } from "@/lib/services/finances/transactions";

import messages from "../../../../../../../messages/en.json";
import { AccountMovements } from "./AccountMovements";
import { MovementSearchBar } from "./MovementSearchBar";
import { TransactionList } from "./TransactionList";

function render(element: ReactNode): string {
  return renderToStaticMarkup(
    // createElement's typings only accept the provider's required children as
    // a prop; tests are .ts (no JSX), so there is no other way to pass them.
    // eslint-disable-next-line react/no-children-prop
    createElement(NextIntlClientProvider, {
      locale: "en",
      messages,
      children: element,
    })
  );
}

function tx(
  id: string,
  bookingDate: string,
  counterparty: string,
  overrides: Partial<StoredTransaction> = {}
): StoredTransaction {
  return {
    id,
    accountId: "a-1",
    status: "booked",
    amount: "-13.99",
    currency: "EUR",
    bookingDate,
    valueDate: null,
    transactionDate: null,
    counterparty,
    description: null,
    ...overrides,
  };
}

describe("MovementSearchBar", () => {
  function bar(
    search = EMPTY_SEARCH,
    { currency = "EUR" }: { currency?: string | null } = {}
  ): string {
    return render(
      createElement(MovementSearchBar, {
        search,
        onChange: () => undefined,
        currency,
        defaultPanelOpen: true,
      })
    );
  }

  it("names the text box", () => {
    expect(bar()).toMatch(/<input[^>]*aria-label="Search movements"/);
  });

  it("flags an amount it cannot read", () => {
    const html = bar({ ...EMPTY_SEARCH, min: "abc" });
    expect(html.match(/aria-invalid="true"/g)).toHaveLength(1);
    expect(html).toContain("Enter an amount, for example 20 or 20.50");
  });

  it("does not complain about readable or missing amounts", () => {
    expect(bar({ ...EMPTY_SEARCH, min: "20" })).not.toContain("aria-invalid");
  });

  it("marks the quick range in use", () => {
    const html = bar({ text: "", min: "50", max: "100" });
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-pressed="true"[^>]*>€50 – €100</);
  });

  it("shows no currency when the accounts use several", () => {
    expect(bar(EMPTY_SEARCH, { currency: null })).not.toContain("€");
  });
});

describe("TransactionList", () => {
  function list(
    transactions: StoredTransaction[],
    props: {
      view?: "month" | "history";
      text?: string;
      accountTitles?: Map<string, string>;
    } = {}
  ): string {
    return render(
      createElement(TransactionList, {
        transactions,
        view: props.view ?? "month",
        search: props.text ? { ...EMPTY_SEARCH, text: props.text } : null,
        accountTitles: props.accountTitles ?? null,
        today: "2026-12-16",
        emptyState: "Nothing here",
        footer: null,
      })
    );
  }
  const cafe = tx("t1", "2026-11-06", "Café Central");

  it("shows day totals and no highlights without a search", () => {
    const html = list([cafe, tx("t2", "2026-11-06", "Repsol")]);
    expect(html).not.toContain("<mark");
    expect(html).toContain("-€27.98");
  });

  it("highlights matches and hides day totals while searching", () => {
    const html = list([cafe], { text: "cafe" });
    expect(html).toMatch(/<mark[^>]*>Café<\/mark> Central/);
    expect(html.match(/-€13\.99/g)).toHaveLength(1);
  });

  it("never highlights the account name", () => {
    const html = list([cafe], {
      text: "c",
      accountTitles: new Map([["a-1", "Checking"]]),
    });
    expect(html).toContain("Checking");
    expect(html.match(/<mark/g)).toHaveLength(1);
  });

  it("groups the history by month, with counts and dates", () => {
    const html = list(
      [
        tx("t1", "2026-11-02", "Netflix"),
        tx("t2", "2026-10-27", "Netflix"),
        tx("t3", "2026-10-03", "Netflix"),
      ],
      { view: "history", text: "netflix" }
    );
    expect(html).toMatch(
      /November 2026.*1 movement<.*October 2026.*2 movements</
    );
    expect(html).toContain("Oct 27");
    expect(html).toContain("Oct 3");
  });

  it("shows the empty state only when nothing matches", () => {
    const pending = tx("p1", "2026-11-06", "Netflix", { status: "pending" });
    expect(list([], { text: "netflix" })).toContain("Nothing here");
    expect(list([pending], { text: "netflix" })).not.toContain("Nothing here");
    expect(list([pending])).toContain("Nothing here");
  });
});

describe("AccountMovements", () => {
  function section(
    transactions: StoredTransaction[],
    historyText: string | null
  ): string {
    return render(
      createElement(AccountMovements, {
        connectionId: "c-1",
        view: {
          account: null,
          month: "2026-11",
          history: historyText ? { ...EMPTY_SEARCH, text: historyText } : null,
        },
        allCard: {
          title: "All accounts",
          subtitle: null,
          balance: null,
          note: "",
        },
        accounts: [],
        months: ["2026-11", "2026-10"],
        transactions,
        currency: "EUR",
        accountTitles: null,
        today: "2026-12-16",
      })
    );
  }

  it("starts on the month, without offering the history", () => {
    const html = section([tx("t1", "2026-11-02", "Netflix")], null);
    expect(html).toContain("Previous month");
    expect(html).toContain("November 2026");
    expect(html).not.toContain("Search the full history");
    expect(html).not.toContain("Clear filters");
  });

  it("shows a history search with the way back to the month", () => {
    const html = section([tx("t1", "2026-10-27", "Netflix")], "netflix");
    expect(html).toContain("Back to November 2026");
    expect(html).not.toContain("Previous month");
    expect(html).toContain('value="netflix"');
    expect(html).toMatch(/1 movement<\/strong> in the full history/);
    expect(html).not.toContain("Search the full history");
  });

  it("says how far back the data goes when the history has no match", () => {
    const html = section([], "netflix");
    expect(html).toContain("Nothing in the full history");
    expect(html).toContain("We only store movements since October 2026.");
  });
});
