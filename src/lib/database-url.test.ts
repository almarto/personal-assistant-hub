import { describe, expect, it } from "vitest";

import { withExplicitSslMode } from "./database-url";

describe("withExplicitSslMode", () => {
  it.each(["prefer", "require", "verify-ca"])(
    "names the check pg already makes for sslmode=%s",
    (mode) => {
      expect(
        withExplicitSslMode(
          `postgresql://user:p%40ss@db.example.com/app?sslmode=${mode}&channel_binding=require`
        )
      ).toBe(
        "postgresql://user:p%40ss@db.example.com/app?sslmode=verify-full&channel_binding=require"
      );
    }
  );

  it.each([
    "postgresql://user:pass@localhost:5433/app",
    "postgresql://user:pass@localhost/app?sslmode=disable",
    "postgresql://user:pass@localhost/app?sslmode=verify-full",
    "postgresql://user:pass@localhost/app?uselibpqcompat=true&sslmode=require",
    undefined,
  ])("leaves %s as it is", (url) => {
    expect(withExplicitSslMode(url)).toBe(url);
  });
});
