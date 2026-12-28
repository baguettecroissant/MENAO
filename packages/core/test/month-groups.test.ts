import { describe, expect, it } from "vitest";
import { monthGroups } from "../src/money-figures";
import { matchesExpenseFilter, parseExpenseFilter } from "../src/expenses";

describe("monthGroups", () => {
  it("range par mois, le plus récent d'abord, avec le total", () => {
    const rows = [
      { d: "2026-11-30", c: 1000 },
      { d: "2026-12-02", c: 2000 },
      { d: "2026-12-20", c: -500 },
      { d: "2025-12-31", c: 700 },
    ];
    const groups = monthGroups(
      rows,
      (r) => r.d,
      (r) => r.c,
    );
    expect(groups.map((g) => [g.month, g.rows.length, g.cents])).toEqual([
      ["2026-12", 2, 1500],
      ["2026-11", 1, 1000],
      ["2025-12", 1, 700],
    ]);
  });
  it("aucune ligne, aucun mois", () => {
    expect(
      monthGroups(
        [],
        () => "",
        () => 0,
      ),
    ).toEqual([]);
  });
});

describe("dépenses à classer", () => {
  it("garde celles sans chantier, payées ou non", () => {
    const today = "2026-12-28";
    const rows = [
      { paid_on: "2026-12-01", due_on: null, chantier_id: null },
      { paid_on: null, due_on: null, chantier_id: "c1" },
      { paid_on: null, due_on: "2026-12-01", chantier_id: null },
    ];
    expect(rows.map((r) => matchesExpenseFilter(r, "a_classer", today))).toEqual([
      true,
      false,
      true,
    ]);
    expect(parseExpenseFilter("a_classer")).toBe("a_classer");
  });
});
