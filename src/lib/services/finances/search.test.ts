import { describe, expect, it } from "vitest";

import type { MovementSearch } from "./search";
import {
  EMPTY_SEARCH,
  isSameSearch,
  isSearching,
  matchesSearch,
  parseAmountInput,
  splitMatch,
  usableSearch,
} from "./search";

function search(overrides: Partial<MovementSearch> = {}): MovementSearch {
  return { ...EMPTY_SEARCH, ...overrides };
}

describe("parseAmountInput", () => {
  it.each([
    ["20", 2000],
    ["20,5", 2050],
    ["20.50", 2050],
    ["1.500", 150000],
    ["1.500,50", 150050],
    ["1,500.50", 150050],
    ["1.234.567", 123456700],
    [" 20 € ", 2000],
    ["-50", 5000],
    ["20,", 2000],
    ["1.500,", 150000],
  ])("reads %j", (value, cents) => {
    expect(parseAmountInput(value)).toEqual({
      kind: "amount",
      cents: BigInt(cents),
    });
  });

  it.each(["", "  "])("treats %j as empty", (value) => {
    expect(parseAmountInput(value)).toEqual({ kind: "empty" });
  });

  it.each(["abc", "1.2.3", "20,505,1", "1.500.50", "€"])(
    "rejects %j",
    (value) => {
      expect(parseAmountInput(value)).toEqual({ kind: "invalid" });
    }
  );
});

describe("matchesSearch", () => {
  const tx = {
    counterparty: "Café Central",
    description: "Pago  con tarjeta",
    amount: "-50.00",
  };

  it.each([
    ["ignores accents", { text: "cafe" }, true],
    ["ignores capitals and repeated spaces", { text: "PAGO CON" }, true],
    ["rejects other text", { text: "repsol" }, false],
    ["accepts everything without a filter", {}, true],
    [
      "ignores the sign and includes the lower end",
      { min: "50", max: "100" },
      true,
    ],
    ["includes the upper end", { max: "50" }, true],
    ["swaps reversed limits", { min: "100", max: "50" }, true],
    ["compares cents", { min: "50.01" }, false],
    ["needs both text and amount", { text: "cafe", min: "60" }, false],
    ["does not apply an unreadable amount", { min: "abc" }, true],
  ])("%s", (_name, filter, expected) => {
    expect(matchesSearch(tx, search(filter))).toBe(expected);
  });

  it("matches accents stored as separate characters", () => {
    const decomposed = { ...tx, counterparty: "Café" };
    expect(matchesSearch(decomposed, search({ text: "café" }))).toBe(true);
  });

  it("finds a movement without any text by amount only", () => {
    const blank = { counterparty: null, description: null, amount: "50.00" };
    expect(matchesSearch(blank, search({ text: "a" }))).toBe(false);
    expect(matchesSearch(blank, search({ min: "50" }))).toBe(true);
  });
});

describe("splitMatch", () => {
  it("cuts around the match, keeping the original text", () => {
    expect(splitMatch("El Café Central", "cafe")).toEqual({
      before: "El ",
      match: "Café",
      after: " Central",
    });
  });

  it.each(["cafe", "", "  "])("leaves the text whole for %j", (text) => {
    expect(splitMatch("Repsol", text)).toEqual({
      before: "Repsol",
      match: "",
      after: "",
    });
  });
});

describe("search state", () => {
  it.each([
    [{}, false],
    [{ text: "  " }, false],
    [{ min: "abc" }, false],
    [{ max: "20" }, true],
    [{ text: "a" }, true],
  ])("isSearching(%j) is %s", (filter, expected) => {
    expect(isSearching(search(filter))).toBe(expected);
  });

  it("keeps only what can be applied", () => {
    expect(usableSearch({ text: " net ", min: "abc", max: " 20 " })).toEqual({
      text: "net",
      min: "",
      max: "20",
    });
  });

  it("compares searches by what they apply", () => {
    const net = search({ text: "net" });
    expect(isSameSearch(net, { text: "net ", min: "x", max: "" })).toBe(true);
    expect(isSameSearch(net, search({ text: "netflix" }))).toBe(false);
  });
});
