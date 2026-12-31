import { describe, expect, it } from "vitest";
import { parseQuickEntry } from "../src/agenda-entry";

// Mardi 1er décembre 2026, 10 h 40 à Paris.
const now = new Date("2026-12-01T09:40:00Z");

describe("saisie rapide en langage naturel (F-200)", () => {
  it("reconnaît une visite et sa durée", () => {
    expect(parseQuickEntry("Visite Mme Leroy terrasse 1h30", now)).toEqual({
      kind: "visite",
      title: "Visite Mme Leroy terrasse",
      date: null,
      endDate: null,
      start: null,
      durationMinutes: 90,
    });
  });

  it("comprend un chantier sur plusieurs jours de la semaine", () => {
    expect(parseQuickEntry("chantier Martin lundi à mercredi 8h", now)).toEqual({
      kind: "chantier",
      title: "Chantier Martin",
      date: "2026-12-07",
      endDate: "2026-12-09",
      start: "08:00",
      durationMinutes: null,
    });
  });

  it("classe un rendez-vous personnel", () => {
    expect(parseQuickEntry("dentiste jeudi 9h", now)).toMatchObject({
      kind: "creneau",
      title: "Dentiste",
      date: "2026-12-03",
      start: "09:00",
    });
  });

  it("lit « du 8 au 10 déc » et garde le titre", () => {
    expect(parseQuickEntry("Terrasse Leroy du 8 au 10 déc 8h", now)).toEqual({
      kind: null,
      title: "Terrasse Leroy",
      date: "2026-12-08",
      endDate: "2026-12-10",
      start: "08:00",
      durationMinutes: null,
    });
  });

  it("calcule la durée d'une plage « de 14h à 15h30 »", () => {
    expect(parseQuickEntry("rdv Garnier demain de 14h à 15h30", now)).toMatchObject({
      kind: "visite",
      title: "Rdv Garnier",
      date: "2026-12-02",
      start: "14:00",
      durationMinutes: 90,
    });
  });

  it("comprend aujourd'hui, après-demain et les heures avec minutes", () => {
    expect(parseQuickEntry("métré aujourd'hui 16:15", now)).toMatchObject({
      date: "2026-12-01",
      start: "16:15",
    });
    expect(parseQuickEntry("pose après-demain à 7h45", now)).toMatchObject({
      kind: "chantier",
      date: "2026-12-03",
      start: "07:45",
    });
  });

  it("prend le jour de la semaine qui vient (aujourd'hui compris)", () => {
    expect(parseQuickEntry("banque mardi 17h", now).date).toBe("2026-12-01");
    expect(parseQuickEntry("banque lundi 17h", now).date).toBe("2026-12-07");
  });

  it("lit les dates chiffrées et le mois prochain de l'année suivante", () => {
    expect(parseQuickEntry("visite 15/01 10h", now).date).toBe("2027-01-15");
    expect(parseQuickEntry("visite le 3 mars", now).date).toBe("2027-03-03");
    expect(parseQuickEntry("visite le 20", now).date).toBe("2026-12-20");
    // Le 1er est passé à 10 h 40 ? Non : c'est aujourd'hui.
    expect(parseQuickEntry("visite le 1er", now).date).toBe("2026-12-01");
  });

  it("comprend demi-journée, journée et minutes", () => {
    expect(parseQuickEntry("bureau vendredi demi-journée", now)).toMatchObject({
      kind: "creneau",
      date: "2026-12-04",
      durationMinutes: 240,
    });
    expect(parseQuickEntry("chantier Roux jeudi journée", now)).toMatchObject({
      start: "08:00",
      durationMinutes: 480,
    });
    expect(parseQuickEntry("appel fournisseur 30 min", now).durationMinutes).toBe(30);
  });

  it("ne transforme pas un texte sans date en rendez-vous daté", () => {
    expect(parseQuickEntry("Rappeler M. Faure", now)).toEqual({
      kind: null,
      title: "Rappeler M. Faure",
      date: null,
      endDate: null,
      start: null,
      durationMinutes: null,
    });
    expect(parseQuickEntry("   ", now).title).toBe("");
  });

  it("ignore une date impossible", () => {
    expect(parseQuickEntry("visite 31/02 9h", now)).toMatchObject({ date: null, start: "09:00" });
  });
});

// F-491 : une plage à cheval sur deux mois perdait sa fin, un chantier de trois mois tenait sur un jour.
describe("parseQuickEntry : longs chantiers", () => {
  // Jeudi 31 décembre 2026.
  const end = new Date("2026-12-31T09:00:00Z");
  const span = (text: string) => {
    const q = parseQuickEntry(text, end);
    return [q.date, q.endDate, q.title];
  };
  it.each([
    ["Santini du 1 mars au 28 mai 8h", "2027-03-01", "2027-05-28", "Santini"],
    ["Santini du 1er mars au 28 mai", "2027-03-01", "2027-05-28", "Santini"],
    ["Santini du premier mars au 28 mai", "2027-03-01", "2027-05-28", "Santini"],
    ["Santini du 20 janvier au 5 février", "2027-01-20", "2027-02-05", "Santini"],
    ["Santini du 28 au 3 avril", "2027-03-28", "2027-04-03", "Santini"],
    ["Santini du 20 décembre 2027 au 7 janvier 2028", "2027-12-20", "2028-01-07", "Santini"],
    ["Santini du 20 novembre au 7 janvier", "2027-11-20", "2028-01-07", "Santini"],
    ["Santini du 1/3 au 28/5", "2027-03-01", "2027-05-28", "Santini"],
    ["Santini du lundi 4 au vendredi 15 janvier", "2027-01-04", "2027-01-15", "Santini"],
    ["Santini du 8 au 10 janvier", "2027-01-08", "2027-01-10", "Santini"],
    ["Santini du 4 au 8", "2027-01-04", "2027-01-08", "Santini"],
    ["Santini lundi jusqu'au 20 janvier", "2027-01-04", "2027-01-20", "Santini"],
    ["Santini le 4 janvier jusqu'à vendredi", "2027-01-04", "2027-01-08", "Santini"],
    ["Santini lundi pendant 3 semaines", "2027-01-04", "2027-01-24", "Santini"],
    ["Santini lundi 3 jours", "2027-01-04", "2027-01-06", "Santini"],
    ["Santini jeudi 7 janvier pendant 3 jours", "2027-01-07", "2027-01-11", "Santini"],
    ["Santini le 1er mars pendant 2 mois", "2027-03-01", "2027-04-30", "Santini"],
  ])("« %s »", (text, first, last, title) => {
    expect(span(text)).toEqual([first, last, title]);
  });

  it("comprend un délai", () => {
    expect(span("Visite Leroy dans 3 jours")).toEqual(["2027-01-03", null, "Visite Leroy"]);
    expect(span("Visite Leroy dans 2 semaines")).toEqual(["2027-01-14", null, "Visite Leroy"]);
  });

  it("ne prend pas une fin avant le début", () => {
    expect(span("Santini le 20 janvier jusqu'au 10 janvier").slice(0, 2)).toEqual([
      "2027-01-20",
      null,
    ]);
  });

  it("garde l'heure et la durée d'une visite", () => {
    const q = parseQuickEntry("Visite Mme Leroy lundi 14h 1h30", end);
    expect([q.date, q.endDate, q.start, q.durationMinutes]).toEqual([
      "2027-01-04",
      null,
      "14:00",
      90,
    ]);
  });
});
