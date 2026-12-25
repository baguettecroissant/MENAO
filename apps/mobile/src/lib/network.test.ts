import { afterEach, describe, expect, it, vi } from "vitest";
import { networkFailedSince, noteNetworkFailure, watchedFetch } from "./network";

const answer = (status: number) => vi.fn(async () => new Response(null, { status }));

describe("coupures de réseau", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    noteNetworkFailure(0);
  });

  it("retient une coupure à partir de l'heure où elle arrive", () => {
    noteNetworkFailure(1_000);
    expect(networkFailedSince(999)).toBe(true);
    expect(networkFailedSince(1_000)).toBe(true);
    expect(networkFailedSince(1_001)).toBe(false);
  });

  it("note une requête qui n'aboutit pas, et laisse passer l'erreur", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Network request failed")));
    const start = Date.now();
    await expect(watchedFetch("https://exemple.test")).rejects.toThrow("Network request failed");
    expect(networkFailedSince(start)).toBe(true);
  });

  it("note un serveur indisponible, pas un refus", async () => {
    const start = Date.now();
    vi.stubGlobal("fetch", answer(404));
    await watchedFetch("https://exemple.test");
    expect(networkFailedSince(start)).toBe(false);
    vi.stubGlobal("fetch", answer(503));
    await watchedFetch("https://exemple.test");
    expect(networkFailedSince(start)).toBe(true);
  });

  it("ne prend pas une lecture abandonnée pour une coupure", async () => {
    const aborted = Object.assign(new Error("Aborted"), { name: "AbortError" });
    vi.stubGlobal("fetch", () => Promise.reject(aborted));
    const start = Date.now();
    await expect(watchedFetch("https://exemple.test")).rejects.toThrow("Aborted");
    expect(networkFailedSince(start)).toBe(false);
  });
});
