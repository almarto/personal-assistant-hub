import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import manifest from "./manifest";

const PNG_SIGNATURE = "89504e470d0a1a0a";

/** The real size of a PNG, or null if the file is in another format. */
function pngSize(path: string): string | null {
  const file = readFileSync(join(process.cwd(), path));
  if (file.subarray(0, 8).toString("hex") !== PNG_SIGNATURE) return null;
  return `${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`;
}

describe("app icons", () => {
  const icons = manifest().icons ?? [];

  it("declares the sizes that phones ask for", () => {
    expect(icons.map(({ sizes, purpose }) => `${sizes} ${purpose}`)).toEqual([
      "192x192 any",
      "512x512 any",
      "512x512 maskable",
    ]);
  });

  it.each(icons)("$src is a PNG of its declared size", ({ src, sizes }) => {
    expect(pngSize(`public${src}`)).toBe(sizes);
  });

  it.each([
    ["apple-icon.png", "180x180"],
    ["icon.png", "96x96"],
  ])("%s is a PNG of %s", (file, size) => {
    expect(pngSize(`src/app/${file}`)).toBe(size);
  });
});
