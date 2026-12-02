import { describe, expect, it } from "vitest";

import { normalizeStoreName } from "./normalize";

describe("normalizeStoreName", () => {
  it("lowercases, strips accents, punctuation and a trailing legal form", () => {
    expect(normalizeStoreName("  Leroy Merlín España S.L.U. ")).toBe("leroy merlin espana");
  });

  it("collapses repeated spaces before removing the legal form", () => {
    expect(normalizeStoreName("BAUHAUS  S.A.")).toBe("bauhaus");
  });

  it("keeps a legal-form word that is part of the name", () => {
    expect(normalizeStoreName("Sala Blanca")).toBe("sala blanca");
  });

  it("matches the same store written differently", () => {
    expect(normalizeStoreName("Norauto, S.A.U.")).toBe(normalizeStoreName("NORAUTO"));
  });
});
