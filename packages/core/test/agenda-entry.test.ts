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
