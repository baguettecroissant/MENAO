import { describe, expect, it } from "vitest";
import { notificationGroups } from "../src/notification-groups";

describe("notificationGroups (ADR 0258, 0441)", () => {
  const now = new Date("2026-11-08T21:30:00Z"); // dimanche 8 nov., 22 h 30 à Paris

  it("range au jour de Paris, ordre conservé", () => {
    const items = [
      { id: "a", createdAt: "2026-11-08T20:00:00Z" },
      { id: "b", createdAt: "2026-11-07T23:30:00Z" }, // 8 nov., 0 h 30 à Paris
      { id: "c", createdAt: "2026-11-07T22:30:00Z" }, // 7 nov., 23 h 30 à Paris
      { id: "d", createdAt: "2026-11-06T10:00:00Z" },
      { id: "e", createdAt: "2026-11-02T10:00:00Z" }, // il y a 6 jours
      { id: "f", createdAt: "2026-11-01T10:00:00Z" }, // il y a 7 jours
    ];
    const groups = notificationGroups(items, now);
    expect(groups.today.map((i) => i.id)).toEqual(["a", "b"]);
    expect(groups.yesterday.map((i) => i.id)).toEqual(["c"]);
    expect(groups.week.map((i) => i.id)).toEqual(["d", "e"]);
    expect(groups.earlier.map((i) => i.id)).toEqual(["f"]);
  });

  it("liste vide", () => {
    expect(notificationGroups([], now)).toEqual({
      today: [],
      yesterday: [],
      week: [],
      earlier: [],
    });
  });
});
