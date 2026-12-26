import { describe, expect, it } from "vitest";
import { allRows } from "./all-rows";

const table = Array.from({ length: 2345 }, (_, i) => i);

describe("allRows : une lecture plus longue qu'une page", () => {
  it("rend toutes les lignes, dans l'ordre", async () => {
    const asked: [number, number][] = [];
    const rows = await allRows(async (from, to) => {
      asked.push([from, to]);
      return { data: table.slice(from, to + 1), error: null };
    });
    expect(rows).toEqual(table);
    expect(asked).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("s'arrête après une page juste pleine", async () => {
    const full = table.slice(0, 1000);
    const rows = await allRows(async (from, to) => ({
      data: full.slice(from, to + 1),
      error: null,
    }));
    expect(rows).toHaveLength(1000);
  });

  it("une page manquée : rien plutôt qu'une liste coupée", async () => {
    const rows = await allRows(async (from, to) =>
      from === 0
        ? { data: table.slice(from, to + 1), error: null }
        : { data: null, error: new Error("réseau") },
    );
    expect(rows).toBeNull();
  });
});
