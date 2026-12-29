import { describe, expect, it } from "vitest";
import { isPublicHoliday } from "../src/public-holidays";

describe("jours fériés", () => {
  it("les onze jours de 2027, et eux seuls", () => {
    const days: string[] = [];
    for (let at = Date.UTC(2027, 0, 1); at < Date.UTC(2028, 0, 1); at += 86_400_000) {
      const date = new Date(at).toISOString().slice(0, 10);
      if (isPublicHoliday(date)) days.push(date);
    }
    expect(days).toEqual([
      "2027-01-01",
      "2027-03-29",
      "2027-05-01",
      "2027-05-06",
      "2027-05-08",
      "2027-05-17",
      "2027-07-14",
      "2027-08-15",
      "2027-11-01",
      "2027-11-11",
      "2027-12-25",
    ]);
  });

  it("lundi de Pâques d'autres années", () => {
    expect(["2025-04-21", "2026-04-06", "2028-04-17", "2038-04-26"].every(isPublicHoliday)).toBe(
      true,
    );
    expect(isPublicHoliday("2026-04-05")).toBe(false);
  });
});
