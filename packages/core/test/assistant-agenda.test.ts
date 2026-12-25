import { describe, expect, it } from "vitest";
import {
  assistantAgendaBlock,
  assistantAgendaText,
  type AssistantAgendaChantier,
  type AssistantAgendaInput,
} from "../src/assistant-agenda";

// Mardi 8 décembre 2026, 16 h 05 à Paris (UTC+1).
const now = new Date("2026-12-08T15:05:00Z");

const chantier = (over: Partial<AssistantAgendaChantier> = {}): AssistantAgendaChantier => ({
  chantier_id: "c1",
  title: "Création d'une chambre par une cloison",
  status: "en_cours",
  client_first_name: "Camille",
  client_last_name: "durand",
  adresse: "Rue de France 06000 Nice",
  code_postal: "06000",
  ville_nom: "Nice",
  start_at: "2026-12-08T10:30:00Z",
  ...over,
});

const input = (over: Partial<AssistantAgendaInput> = {}): AssistantAgendaInput => ({
  now,
  chantiers: [chantier()],
  appointments: [],
  workSlots: [],
  blocked: [],
  absences: [],
  ...over,
});

describe("agenda de l'assistant de l'espace artisan (F-269)", () => {
  it("jours de travaux et visite de demain, avec client et adresse sans doublon", () => {
    const text = assistantAgendaText(
      input({
        chantiers: [
          chantier(),
          chantier({
            chantier_id: "c2",
            title: "Climatisation gainable",
            status: "rdv_planifie",
            client_first_name: "Lucas",
            client_last_name: "Martin",
            adresse: "3 chemin des Pins",
            code_postal: "06700",
            ville_nom: "Saint-Laurent-du-Var",
            start_at: null,
          }),
        ],
        workSlots: [
          { chantier_id: "c1", starts_at: "2026-12-08T07:00:00Z", ends_at: "2026-12-08T16:00:00Z" },
          { chantier_id: "c1", starts_at: "2026-12-09T07:00:00Z", ends_at: "2026-12-09T16:00:00Z" },
          { chantier_id: "c1", starts_at: "2026-12-10T07:00:00Z", ends_at: "2026-12-10T16:00:00Z" },
        ],
        appointments: [
          { chantier_id: "c2", starts_at: "2026-12-10T12:30:00Z", duration_minutes: 60 },
        ],
      }),
    );
    expect(text.split("\n")).toEqual([
      "- mardi 8 décembre, 08:00-17:00 : travaux (jour 1 sur 3) — « Création d'une chambre par une cloison », Camille D., Rue de France 06000 Nice",
      "- mercredi 9 décembre, 08:00-17:00 : travaux (jour 2 sur 3) — « Création d'une chambre par une cloison », Camille D., Rue de France 06000 Nice",
      "- jeudi 10 décembre, 08:00-17:00 : travaux (jour 3 sur 3) — « Création d'une chambre par une cloison », Camille D., Rue de France 06000 Nice",
      "- jeudi 10 décembre, 13:30-14:30 : visite — « Climatisation gainable », Lucas M., 3 chemin des Pins, 06700 Saint-Laurent-du-Var",
    ]);
  });

  it("démarrage seul quand le chantier n'a pas de jour de travaux ce jour-là", () => {
    const text = assistantAgendaText(input());
    expect(text).toBe(
      "- mardi 8 décembre, 11:30 : démarrage des travaux — « Création d'une chambre par une cloison », Camille D., Rue de France 06000 Nice",
    );
  });

  it("créneau bloqué répété chaque semaine, absences, chantiers annulés et éléments hors période", () => {
    const text = assistantAgendaText(
      input({
        chantiers: [chantier({ status: "annule" })],
        appointments: [
          { chantier_id: "c1", starts_at: "2026-12-09T09:00:00Z", duration_minutes: null },
        ],
        blocked: [
          {
            starts_at: "2026-11-25T12:30:00Z",
            ends_at: "2026-11-25T16:30:00Z",
            label: "Formation fluides",
            place: "Nice",
            repeat_until: "2026-12-31",
          },
          {
            starts_at: "2026-12-20T08:00:00Z",
            ends_at: "2026-12-20T09:00:00Z",
            label: null,
            place: null,
            repeat_until: null,
          },
        ],
        absences: [{ starts_on: "2026-12-11", ends_on: "2026-12-12", label: "Congés" }],
      }),
    );
    expect(text.split("\n")).toEqual([
      "- mercredi 9 décembre, 13:30-17:30 : créneau bloqué « Formation fluides », Nice",
      "- du vendredi 11 décembre au samedi 12 décembre : absence « Congés »",
    ]);
  });

  it("premier du mois : « 1er » (F-377)", () => {
    const text = assistantAgendaText({
      ...input({ absences: [{ starts_on: "2027-01-01", ends_on: "2027-01-01", label: "Congés" }] }),
      now: new Date("2026-12-28T09:00:00Z"),
    });
    expect(text).toContain("vendredi 1er janvier");
  });

  it("créneau répété : même heure de Paris après le passage à l'heure d'été", () => {
    const text = assistantAgendaText(
      input({
        now: new Date("2027-03-30T08:00:00Z"),
        chantiers: [],
        blocked: [
          {
            starts_at: "2027-03-24T07:00:00Z",
            ends_at: "2027-03-24T08:00:00Z",
            label: null,
            place: null,
            repeat_until: "2027-04-30",
          },
        ],
      }),
    );
    expect(text).toBe("- mercredi 31 mars, 08:00-09:00 : créneau bloqué");
  });

  it("bloc du résumé : date du jour, puis l'agenda ou « rien de prévu »", () => {
    expect(assistantAgendaBlock(input({ chantiers: [] }))).toBe(
      "Aujourd'hui : mardi 8 décembre 2026, 16:05 (heure de Paris).\nAgenda d'aujourd'hui et des 6 jours suivants : rien de prévu (ni visite, ni jour de travaux, ni créneau bloqué, ni absence).",
    );
    expect(assistantAgendaBlock(input())).toContain(
      "Agenda d'aujourd'hui et des 6 jours suivants :\n- mardi 8 décembre, 11:30",
    );
  });
});
