import { describe, expect, it } from "vitest";
import {
  worksBar,
  worksGroups,
  worksStarts,
  worksToDate,
  worksWindow,
  type WorksSource,
} from "../src";

const today = "2026-12-28";
const row = (chantier_id: string, over: Partial<WorksSource> = {}): WorksSource => ({
  chantier_id,
  status: "planifie",
  title: `Chantier ${chantier_id}`,
  ville_nom: "Nice",
  client_first_name: "Élise",
  client_last_name: "Garnier",
  start_at: null,
  works_end_at: null,
  ...over,
});
const at = (day: string, time = "08:00") => `${day}T${time}:00+01:00`;

describe("chantiers de l'agenda (F-450)", () => {
  it("range par groupe, sans les devis en attente ni les annulés", () => {
    const g = worksGroups(
      [
        row("venir", { start_at: at("2027-01-11"), works_end_at: at("2027-01-15", "17:00") }),
        row("signe", { status: "devis_signe" }),
        row("cours", {
          status: "en_cours",
          start_at: at("2026-12-22"),
          works_end_at: at("2027-01-07"),
        }),
        row("fini", {
          status: "cloture",
          start_at: at("2026-11-02"),
          works_end_at: at("2026-11-06"),
        }),
        row("devis", { status: "devis_envoye" }),
        row("annule", { status: "annule", start_at: at("2026-12-01") }),
      ],
      today,
    );
    expect(g.en_cours.map((r) => [r.chantierId, r.left])).toEqual([["cours", 10]]);
    expect(g.a_venir.map((r) => [r.chantierId, r.first, r.last, r.left])).toEqual([
      ["venir", "2027-01-11", "2027-01-15", 14],
    ]);
    expect(g.a_planifier.map((r) => r.chantierId)).toEqual(["signe"]);
    expect(g.termines.map((r) => r.chantierId)).toEqual(["fini"]);
    expect(g.a_venir[0]).toMatchObject({ client: "Élise Garnier", town: "Nice" });
  });

  it("part du premier jour posé quand aucun démarrage n'est convenu (F-451)", () => {
    const planned = row("pose", { works_end_at: at("2027-01-08", "17:00") });
    const sources = [
      planned,
      row("ancien", { status: "cloture", works_end_at: at("2026-06-05") }),
      row("sans"),
    ];
    expect(worksToDate(sources, today)).toEqual(["pose"]);
    const starts = worksStarts([
      { chantier_id: "pose", starts_at: at("2027-01-06") },
      { chantier_id: "pose", starts_at: at("2027-01-05") },
    ]);
    expect(starts).toEqual({ pose: at("2027-01-05") });
    const [read] = worksGroups([{ ...planned, works_start_at: starts.pose }], today).a_venir;
    expect(read).toMatchObject({ first: "2027-01-05", last: "2027-01-08", left: 8 });
    // Démarrage convenu avant le premier jour posé : c'est lui qui compte.
    const early = { ...planned, start_at: at("2026-12-25"), works_start_at: at("2026-12-29") };
    expect(worksGroups([early], today).en_cours[0]).toMatchObject({ first: "2026-12-25" });
  });

  it("compte comme en cours un chantier dont le premier jour est arrivé", () => {
    const g = worksGroups(
      [
        row("a", { start_at: at(today), works_end_at: at("2026-12-30") }),
        row("b", { status: "acompte_paye", start_at: at("2027-01-02") }),
      ],
      today,
    );
    expect(g.en_cours.map((r) => r.chantierId)).toEqual(["a"]);
    expect(
      worksGroups([row("c", { status: "en_cours", start_at: at("2026-12-22") })], today).en_cours,
    ).toMatchObject([{ first: "2026-12-22", last: null, left: null }]);
    expect(g.a_venir.map((r) => [r.chantierId, r.last])).toEqual([["b", "2027-01-02"]]);
  });

  it("trie : fin la plus proche, départ le plus proche, terminé le plus récent, sans date à la fin", () => {
    const g = worksGroups(
      [
        row("t0", { status: "cloture" }),
        row("t1", { status: "cloture", start_at: at("2026-10-01") }),
        row("t2", { status: "receptionne", start_at: at("2026-12-10") }),
        row("v2", { start_at: at("2027-02-01") }),
        row("v1", { start_at: at("2027-01-05") }),
      ],
      today,
    );
    expect(g.termines.map((r) => r.chantierId)).toEqual(["t2", "t1", "t0"]);
    expect(g.a_venir.map((r) => r.chantierId)).toEqual(["v1", "v2"]);
  });

  it("montre seize semaines, dont cinq avant la date, découpées par mois", () => {
    const w = worksWindow(today);
    expect([w.from, w.to, w.days]).toEqual(["2026-11-23", "2027-03-14", 112]);
    expect(w.months.map((m) => m.month)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
    ]);
    expect(w.months.reduce((sum, m) => sum + m.size, 0)).toBeCloseTo(1);
  });

  it("place les barres, coupe aux bords et dit de quel côté chercher", () => {
    const w = worksWindow(today);
    expect(worksBar({ first: "2026-12-28", last: "2027-01-03" }, w)).toEqual({
      side: "in",
      at: 35 / 112,
      size: 7 / 112,
      cutLeft: false,
      cutRight: false,
    });
    expect(worksBar({ first: "2026-11-01", last: "2026-11-23" }, w)).toMatchObject({
      at: 0,
      size: 1 / 112,
      cutLeft: true,
    });
    expect(worksBar({ first: "2026-10-01", last: "2026-10-05" }, w)).toEqual({ side: "before" });
    expect(worksBar({ first: "2027-04-01", last: "2027-04-05" }, w)).toEqual({ side: "after" });
    expect(worksBar({ first: null, last: null }, w)).toBeNull();
  });

  it("prolonge jusqu'à aujourd'hui un chantier en cours qui dépasse sa fin prévue", () => {
    const w = worksWindow(today);
    expect(worksBar({ first: "2026-12-21", last: "2026-12-23" }, w, today)).toMatchObject({
      size: 8 / 112,
    });
    expect(worksBar({ first: "2026-12-22", last: null }, w, today)).toMatchObject({
      size: 7 / 112,
    });
  });
});
