import { describe, expect, it } from "vitest";
import { chantierFilterCounts, chantierMatchesFilter, type FilterableChantier } from "../src";

const now = new Date("2026-12-07T10:00:00Z");
const row = (over: Partial<FilterableChantier>): FilterableChantier => ({
  status: "rdv_planifie",
  appointment_at: null,
  start_at: null,
  ...over,
});

describe("filtres de l'onglet Chantiers (lot 101)", () => {
  it("met dans « Aujourd'hui » la visite et le démarrage du jour, et les travaux en cours", () => {
    expect(
      chantierMatchesFilter(row({ appointment_at: "2026-12-07T15:30:00Z" }), "aujourdhui", now),
    ).toBe(true);
    expect(
      chantierMatchesFilter(row({ appointment_at: "2026-12-08T15:30:00Z" }), "aujourdhui", now),
    ).toBe(false);
    expect(
      chantierMatchesFilter(
        row({ status: "planifie", start_at: "2026-12-07T07:00:00Z" }),
        "aujourdhui",
        now,
      ),
    ).toBe(true);
    expect(chantierMatchesFilter(row({ status: "en_cours" }), "aujourdhui", now)).toBe(true);
  });
  it("bascule le jour à minuit heure de Paris", () => {
    expect(
      chantierMatchesFilter(row({ appointment_at: "2026-12-06T23:30:00Z" }), "aujourdhui", now),
    ).toBe(true);
  });
  it("compte chaque filtre comme la liste qu'il affiche", () => {
    const rows = [
      row({ appointment_at: "2026-12-07T15:30:00Z" }),
      row({ status: "devis_envoye" }),
      row({ status: "devis_signe" }),
      row({ status: "en_cours" }),
      row({ status: "receptionne" }),
      row({ status: "cloture" }),
      row({ status: "annule" }),
    ];
    expect(chantierFilterCounts(rows, now)).toEqual({
      en_cours: 5,
      aujourdhui: 2,
      attente_client: 3,
      travaux: 1,
      termines: 2,
    });
  });
});
