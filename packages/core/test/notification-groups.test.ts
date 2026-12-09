import { describe, expect, it } from "vitest";
import { collapseSameLink, notificationGroups } from "../src/notification-groups";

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

describe("notifications vers la même page (lot 107)", () => {
  it("une seule ligne, la plus récente, avec leur nombre ; non lue si l'une l'est", () => {
    const rows = collapseSameLink([
      { id: "1", href: "/mon-espace/devis/q1", unread: false, title: "Rappel" },
      { id: "2", href: "/mon-espace/chantiers/c1", unread: false, title: "Message" },
      { id: "3", href: "/mon-espace/devis/q1", unread: true, title: "Nouveau devis" },
    ]);
    expect(rows.map((r) => [r.id, r.count, r.unread])).toEqual([
      ["1", 2, true],
      ["2", 1, false],
    ]);
    expect(rows[0]?.items.map((i) => i.id)).toEqual(["1", "3"]);
  });

  it("deux types sur la même page : deux lignes, chacune sous son titre (F-267)", () => {
    const rows = collapseSameLink([
      { id: "1", kind: "avis_reponse", href: "/mon-espace/chantiers/c1", unread: true },
      { id: "2", kind: "paiement_recu", href: "/mon-espace/chantiers/c1", unread: true },
      { id: "3", kind: "paiement_recu", href: "/mon-espace/chantiers/c1", unread: false },
      { id: "4", kind: "devis_recu", href: "/mon-espace/chantiers/c1", unread: false },
    ]);
    expect(rows.map((r) => [r.id, r.kind, r.count])).toEqual([
      ["1", "avis_reponse", 1],
      ["2", "paiement_recu", 2],
      ["4", "devis_recu", 1],
    ]);
  });

  it("ne touche pas à la liste d'origine", () => {
    const items = [
      { href: "/a", unread: false },
      { href: "/a", unread: true },
    ];
    collapseSameLink(items);
    expect(items[0]).toEqual({ href: "/a", unread: false });
  });
});
