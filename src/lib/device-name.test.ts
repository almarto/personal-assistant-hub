import { describe, expect, it } from "vitest";

import { deviceName } from "./device-name";

const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";

describe("deviceName", () => {
  it.each([
    [
      "iPhone",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
      5,
    ],
    ["iPad", MAC, 5],
    ["Mac", MAC, 0],
    [
      "Android",
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
      5,
    ],
    [
      "Windows",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
      10,
    ],
    ["Passkey", "Something/1.0", 0],
  ])("recognizes %s", (name, userAgent, maxTouchPoints) => {
    expect(deviceName(userAgent, maxTouchPoints)).toBe(name);
  });
});
