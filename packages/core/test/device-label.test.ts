import { describe, expect, it } from "vitest";
import { deviceLabel } from "../src/device-label";

describe("nom des appareils connectés (F-322)", () => {
  it.each([
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      { kind: "computer", device: "Mac", client: "Chrome" },
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      { kind: "phone", device: "iPhone", client: "Safari" },
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      { kind: "computer", device: "PC Windows", client: "Edge" },
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      { kind: "phone", device: "Android", client: "Chrome" },
    ],
    [
      "MENAO/42 CFNetwork/1568.200.51 Darwin/24.1.0",
      { kind: "phone", device: "iPhone", client: "Appli MENAO" },
    ],
    ["okhttp/4.12.0", { kind: "phone", device: "Android", client: "Appli MENAO" }],
    [null, { kind: "computer", device: "Ordinateur", client: null }],
  ])("%s", (ua, expected) => {
    expect(deviceLabel(ua)).toEqual(expected);
  });
});
