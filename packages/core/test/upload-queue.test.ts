import { describe, expect, it } from "vitest";
import { inBatches, uploadBatch } from "../src/upload-queue";

describe("inBatches", () => {
  it("découpe en lots, dans l'ordre, sans rien écarter", () => {
    const items = Array.from({ length: 23 }, (_, i) => i);
    const batches = inBatches(items, 10);
    expect(batches.map((b) => b.length)).toEqual([10, 10, 3]);
    expect(batches.flat()).toEqual(items);
    expect(inBatches([], 10)).toEqual([]);
  });
});

describe("uploadBatch", () => {
  const run = async (statuses: string[]) => {
    const progress: string[] = [];
    let calls = 0;
    const result = await uploadBatch(
      statuses.map((_, i) => i),
      async (i) => {
        calls += 1;
        return statuses[i] ?? "ok";
      },
      (done, total) => progress.push(`${done}/${total}`),
    );
    return { result, progress, calls };
  };

  it("garde les photos coupées par le réseau, pas les illisibles", async () => {
    const { result, progress } = await run(["ok", "unreadable", "ok", "unavailable"]);
    expect(result).toEqual({
      added: 2,
      left: [3],
      refused: 1,
      stopped: null,
      last: "unavailable",
    });
    expect(progress).toEqual(["1/4", "2/4", "3/4", "4/4"]);
  });

  it("s'arrête au plafond de photos du chantier, sans rien proposer de renvoyer", async () => {
    const { result, calls } = await run(["ok", "limit", "ok"]);
    expect(result).toMatchObject({ added: 1, left: [], refused: 0, stopped: "limit" });
    expect(calls).toBe(2);
  });

  it("s'arrête à la limite de fréquence et garde tout le reste, dans l'ordre", async () => {
    const { result, calls } = await run(["ok", "rate_limited", "ok", "ok"]);
    expect(result).toMatchObject({ added: 1, left: [1, 2, 3], stopped: "rate_limited" });
    expect(calls).toBe(2);
  });

  it("envoie plusieurs photos à la fois, sans dépasser le nombre prévu (F-268)", async () => {
    let inFlight = 0;
    let most = 0;
    const result = await uploadBatch(
      [1, 2, 3, 4, 5],
      async () => {
        inFlight += 1;
        most = Math.max(most, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight -= 1;
        return "ok";
      },
      undefined,
      3,
    );
    expect(result).toMatchObject({ added: 5, left: [], stopped: null });
    expect(most).toBe(3);
  });

  it("prend un envoi qui casse pour une coupure", async () => {
    const result = await uploadBatch(["a", "b"], async (item) => {
      if (item === "a") throw new TypeError("Failed to fetch");
      return "ok";
    });
    expect(result).toMatchObject({ added: 1, left: ["a"], last: "unavailable" });
  });
});
