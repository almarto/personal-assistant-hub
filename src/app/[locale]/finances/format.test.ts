import { describe, expect, it } from "vitest";

import {
  bankInitials,
  bankTint,
  capitalize,
  defaultCountry,
  formatAmountRange,
  formatMoney,
  formatMonth,
} from "./format";

describe("formatMoney", () => {
  it("formats a decimal string in the locale's currency format", () => {
    // Intl separates the symbol with a non-breaking space.
    expect(formatMoney("1234.5", "EUR", "es").replace(/\s/g, " ")).toBe(
      "1234,50 €"
    );
    expect(formatMoney("-1872.15", "EUR", "en")).toBe("-€1,872.15");
  });

  it("can show the sign of credits", () => {
    expect(formatMoney("20", "EUR", "en", { signed: true })).toBe("+€20.00");
    expect(formatMoney("-2", "EUR", "en", { signed: true })).toBe("-€2.00");
  });
});

describe("bankInitials", () => {
  it("uses the first letters of the first two words", () => {
    expect(bankInitials("Trade Republic")).toBe("TR");
    expect(bankInitials("Banco de Sabadell")).toBe("BD");
  });

  it("uses the first two letters of a single word", () => {
    expect(bankInitials("BBVA")).toBe("BB");
    expect(bankInitials("n26")).toBe("N2");
  });
});

describe("bankTint", () => {
  it("is stable for a name", () => {
    expect(bankTint("BBVA")).toBe(bankTint("BBVA"));
    expect(bankTint("BBVA")).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("defaultCountry", () => {
  it("is Spain when the list has Spanish banks", () => {
    expect(defaultCountry(["DE", "ES", "FR"])).toBe("ES");
  });

  it("is null when it has none", () => {
    expect(defaultCountry(["DE", "FR"])).toBeNull();
    expect(defaultCountry([])).toBeNull();
  });
});

describe("formatMonth", () => {
  it("names the month and year in the locale", () => {
    expect(formatMonth("2026-11", "es")).toBe("noviembre de 2026");
    expect(capitalize(formatMonth("2026-11", "es"), "es")).toBe(
      "Noviembre de 2026"
    );
  });
});

describe("formatAmountRange", () => {
  it("shows both ends with the currency", () => {
    const range = formatAmountRange(50, 100, "EUR", "es");
    expect(range?.kind).toBe("between");
    expect(range?.label).toMatch(/50.*100.*€/);
  });

  it("shows equal ends as one amount", () => {
    const range = formatAmountRange(50, 50, "EUR", "en");
    expect(range).toEqual({ kind: "between", label: "€50" });
  });

  it("keeps two decimals when there are any", () => {
    expect(formatAmountRange(20.5, null, "EUR", "en")).toEqual({
      kind: "from",
      label: "€20.50",
    });
  });

  it("shows plain numbers without a currency", () => {
    expect(formatAmountRange(null, 20, null, "en")).toEqual({
      kind: "to",
      label: "20",
    });
  });

  it("is null without limits", () => {
    expect(formatAmountRange(null, null, "EUR", "es")).toBeNull();
  });
});
