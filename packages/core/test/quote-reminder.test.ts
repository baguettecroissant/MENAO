import { describe, expect, it } from "vitest";
import { quoteReminderState, quotesToFollow, quoteGroups } from "../src/quote-reminder";

const now = new Date("2026-12-28T18:00:00Z");

describe("relancer un devis (F-454)", () => {
  it("pas le jour de l'envoi, puis une fois tous les 3 jours", () => {
    const state = (sentAt: string | null, remindedAt: string | null = null) =>
      quoteReminderState({ sentAt, remindedAt }, now);
    expect(state("2026-12-28T09:00:00Z")).toBe("trop_tot");
    expect(state("2026-12-27T18:00:00Z")).toBe("possible");
    expect(state(null)).toBe("trop_tot");
    expect(state("2026-12-19T09:00:00Z", "2026-12-26T09:00:00Z")).toBe("deja_relance");
    expect(state("2026-12-19T09:00:00Z", "2026-12-25T18:00:00Z")).toBe("possible");
  });

  it("à modifier, puis en attente (le plus ancien d'abord), puis brouillons", () => {
    const quote = (id: string, status: string, sentAt: string | null, chantierStatus: string) => ({
      id,
      status,
      chantierId: id,
      sentAt,
      chantierStatus,
    });
    const rows = [
      quote("brouillon", "brouillon", null, "rdv_planifie"),
      quote("signe", "signe", "2026-12-01T09:00:00Z", "devis_signe"),
      quote("recent", "envoye", "2026-12-26T09:00:00Z", "devis_envoye"),
      quote("ancien", "envoye", "2026-12-19T09:00:00Z", "devis_envoye"),
      quote("annule", "envoye", "2026-12-10T09:00:00Z", "annule"),
      quote("revoir", "revision_demandee", "2026-12-27T09:00:00Z", "devis_en_revision"),
    ];
    expect(quotesToFollow(rows).map((q) => q.id)).toEqual([
      "revoir",
      "ancien",
      "recent",
      "brouillon",
    ]);
  });

  it("ne compte pas deux fois un devis que le client veut faire modifier", () => {
    const quote = (id: string, status: string) => ({
      id,
      status,
      chantierId: "c1",
      sentAt: null,
      chantierStatus: "devis_en_revision",
    });
    const rows = [quote("v2", "brouillon"), quote("v1", "revision_demandee")];
    expect(quotesToFollow(rows).map((q) => q.id)).toEqual(["v1"]);
  });
});

describe("quoteGroups", () => {
  const quote = (id: string, status: string, chantierId = id, sentAt: string | null = null) => ({
    id,
    status,
    chantierId,
    sentAt,
  });
  const ids = (rows: readonly { id: string }[]) => rows.map((r) => r.id);

  it("range chaque devis une seule fois, le plus ancien en attente d'abord", () => {
    const rows = [
      quote("recent", "envoye", "c1", "2026-12-20T10:00:00Z"),
      quote("brouillon", "brouillon"),
      quote("ancien", "envoye", "c2", "2026-12-01T10:00:00Z"),
      quote("signe", "signe"),
      quote("refuse", "refuse"),
      quote("remplace", "remplace"),
      quote("a-modifier", "revision_demandee"),
    ];
    const groups = quoteGroups(rows);
    expect(ids(groups.toSend)).toEqual(["a-modifier", "brouillon"]);
    expect(ids(groups.waiting)).toEqual(["ancien", "recent"]);
    expect(ids(groups.signed)).toEqual(["signe"]);
    expect(ids(groups.past)).toEqual(["refuse", "remplace"]);
  });

  it("laisse la place à la nouvelle version commencée", () => {
    const groups = quoteGroups([
      quote("autre", "brouillon", "c2"),
      quote("v1", "revision_demandee", "c1"),
      quote("v2", "brouillon", "c1"),
    ]);
    expect(ids(groups.toSend)).toEqual(["v2", "autre"]);
    expect([...groups.revising]).toEqual(["c1"]);
    expect(ids(groups.past)).toEqual(["v1"]);
  });
});
