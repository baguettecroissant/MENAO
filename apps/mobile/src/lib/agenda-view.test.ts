import { describe, expect, it } from "vitest";
import {
  absencesInWindow,
  confirmationBadge,
  itemsInWindow,
  offlineWindow,
  parseAgendaSnapshot,
  snapshotOf,
  toClientConfirmation,
  type VisitConfirmation,
} from "./agenda-view";

const now = new Date("2026-12-20T10:00:00Z");
const visit = (over: Partial<VisitConfirmation> = {}): VisitConfirmation => ({
  appointmentId: "a1",
  confirmation: null,
  confirmedAt: null,
  reminderSentAt: null,
  ...over,
});

describe("confirmationBadge", () => {
  it("affiche la réponse du client", () => {
    const start = "2026-12-22T08:00:00Z";
    expect(confirmationBadge(visit({ confirmation: "confirme" }), start, now)).toBe("confirme");
    expect(confirmationBadge(visit({ confirmation: "a_decaler" }), start, now)).toBe("a_decaler");
  });

  it("« En attente » seulement quand le rappel est parti", () => {
    const start = "2026-12-21T08:00:00Z";
    expect(confirmationBadge(visit({ reminderSentAt: "2026-12-20T08:00:00Z" }), start, now)).toBe(
      "en_attente",
    );
  });

  it("« Pas encore confirmé » à moins de 24 h sans rappel connu", () => {
    expect(confirmationBadge(visit(), "2026-12-21T09:00:00Z", now)).toBe("pas_confirme");
    expect(confirmationBadge(visit(), "2026-12-21T11:00:00Z", now)).toBeNull();
  });

  it("rien pour une visite passée ou sans rendez-vous connu", () => {
    expect(
      confirmationBadge(visit({ confirmation: "confirme" }), "2026-12-19T08:00:00Z", now),
    ).toBe(null);
    expect(confirmationBadge(null, "2026-12-21T08:00:00Z", now)).toBeNull();
  });

  it("ramène les valeurs inconnues à « pas de réponse »", () => {
    expect(toClientConfirmation("confirme")).toBe("confirme");
    expect(toClientConfirmation("autre")).toBeNull();
    expect(toClientConfirmation(null)).toBeNull();
  });
});

describe("agenda des 14 jours", () => {
  const window = offlineWindow("2026-12-20");

  it("couvre aujourd'hui et les 13 jours suivants", () => {
    expect(window).toEqual({ first: "2026-12-20", last: "2027-01-02" });
  });

  it("garde les éléments qui commencent dans la fenêtre (jour de Paris)", () => {
    const items = [
      { id: "avant", start: "2026-12-19T22:30:00Z" }, // 19/12 23h30 à Paris
      { id: "minuit", start: "2026-12-19T23:30:00Z" }, // 20/12 0h30 à Paris
      { id: "dernier", start: "2027-01-02T18:00:00Z" },
      { id: "apres", start: "2027-01-02T23:30:00Z" }, // 3/01 à Paris
    ];
    expect(itemsInWindow(items, window).map((i) => i.id)).toEqual(["minuit", "dernier"]);
  });

  it("garde les absences qui touchent la fenêtre", () => {
    const absences = [
      { id: "a", startsOn: "2026-12-10", endsOn: "2026-12-20" },
      { id: "b", startsOn: "2026-12-01", endsOn: "2026-12-19" },
      { id: "c", startsOn: "2027-01-02", endsOn: "2027-01-10" },
      { id: "d", startsOn: "2027-01-03", endsOn: "2027-01-10" },
    ];
    expect(absencesInWindow(absences, window).map((a) => a.id)).toEqual(["a", "c"]);
  });

  it("relit un agenda gardé, refuse un contenu abîmé ou ancien", () => {
    const snap = snapshotOf(
      {
        hours: [],
        items: [{ start: "2026-12-21T08:00:00Z" }, { start: "2027-02-01T08:00:00Z" }],
        absences: [],
      },
      window,
      now,
    );
    expect(snap.data.items).toHaveLength(1);
    expect(snap.savedAt).toBe(now.toISOString());
    expect(parseAgendaSnapshot(JSON.parse(JSON.stringify(snap)))).toEqual(snap);
    expect(parseAgendaSnapshot({ ...snap, v: 2 })).toBeNull();
    expect(parseAgendaSnapshot({ ...snap, data: { items: "x" } })).toBeNull();
    expect(parseAgendaSnapshot(null)).toBeNull();
  });
});
