import { describe, expect, it } from "vitest";
import {
  parseSecretaryCaller,
  secretaryChangedResult,
  secretarySlots,
  secretarySlotsResult,
  spokenWish,
  todaySpoken,
} from "../src/secretary-client";

/** Mardi 12 janvier 2027, 10 h 30 à Paris. */
const now = new Date("2027-01-12T09:30:00Z");
const days = (text: string) => spokenWish(text, now)?.days;
const time = (text: string) => spokenWish(text, now)?.time;

describe("souhait du client, tel qu'il le dit (F-425)", () => {
  it("jours proches et jours de la semaine", () => {
    expect(days("demain")).toEqual(["2027-01-13"]);
    expect(days("après-demain matin")).toEqual(["2027-01-14"]);
    expect(days("aujourd'hui si possible")).toEqual(["2027-01-12"]);
    expect(days("cet après-midi")).toEqual(["2027-01-12"]);
    expect(days("jeudi")).toEqual(["2027-01-14"]);
    // Un mardi, « mardi » est celui de la semaine d'après.
    expect(days("mardi")).toEqual(["2027-01-19"]);
    expect(days("jeudi en huit")).toEqual(["2027-01-21"]);
    expect(days("mardi ou vendredi")).toEqual(["2027-01-15", "2027-01-19"]);
    expect(days("jeudi de la semaine prochaine")).toEqual(["2027-01-21"]);
  });

  it("semaines et périodes", () => {
    expect(days("la semaine prochaine")).toEqual([
      "2027-01-18",
      "2027-01-19",
      "2027-01-20",
      "2027-01-21",
      "2027-01-22",
      "2027-01-23",
      "2027-01-24",
    ]);
    expect(days("en fin de semaine")).toEqual(["2027-01-14", "2027-01-15", "2027-01-16"]);
    expect(days("en début de semaine")).toEqual(["2027-01-18", "2027-01-19"]);
    expect(days("dans deux semaines")?.[0]).toBe("2027-01-25");
    expect(days("dans quinze jours")).toContain("2027-01-27");
    expect(days("la semaine du dix-huit janvier")).toHaveLength(7);
    expect(days("dans deux heures")).toEqual(["2027-01-12"]);
    expect(time("dans deux heures")).toBeNull();
    expect(days("ce week-end")).toEqual(["2027-01-16", "2027-01-17"]);
    expect(days("cette semaine")).toEqual([
      "2027-01-12",
      "2027-01-13",
      "2027-01-14",
      "2027-01-15",
      "2027-01-16",
      "2027-01-17",
    ]);
    // Au-delà de 29 jours, rien n'est réservable.
    expect(days("le mois prochain")).toEqual([
      "2027-02-01",
      "2027-02-02",
      "2027-02-03",
      "2027-02-04",
      "2027-02-05",
      "2027-02-06",
      "2027-02-07",
      "2027-02-08",
      "2027-02-09",
      "2027-02-10",
    ]);
  });

  it("dates, en lettres comme en chiffres", () => {
    expect(days("le vingt et un janvier")).toEqual(["2027-01-21"]);
    expect(days("le 21")).toEqual(["2027-01-21"]);
    expect(days("jeudi quatorze janvier")).toEqual(["2027-01-14"]);
    expect(days("le premier février")).toEqual(["2027-02-01"]);
    expect(days("le 5")).toEqual(["2027-02-05"]);
    expect(days("le 21/01")).toEqual(["2027-01-21"]);
    expect(days("2027-01-21")).toEqual(["2027-01-21"]);
    expect(days("à partir du vingt janvier")?.[0]).toBe("2027-01-20");
    expect(days("après le vingt janvier")?.[0]).toBe("2027-01-21");
    expect(days("à partir de jeudi")?.slice(0, 2)).toEqual(["2027-01-14", "2027-01-15"]);
    // Une date passée est celle de l'année d'après, hors de portée : aucun créneau exact.
    expect(days("le trois janvier")).toEqual(["2028-01-03"]);
  });

  it("moment de la journée", () => {
    expect(time("jeudi matin")).toEqual({ from: 0, to: 720 });
    expect(time("demain après-midi")).toEqual({ from: 720, to: 1440 });
    expect(time("en fin de journée")).toEqual({ from: 960, to: 1440 });
    expect(time("après seize heures")).toEqual({ from: 960, to: 1440 });
    expect(time("avant dix heures trente")).toEqual({ from: 0, to: 630 });
    expect(time("vers dix heures")).toEqual({ from: 510, to: 690, around: 600 });
    expect(time("à trois heures")).toMatchObject({ around: 900 });
    expect(time("à 14h30")).toMatchObject({ around: 870 });
    expect(time("entre neuf heures et onze heures")).toEqual({ from: 540, to: 660 });
    expect(time("entre midi et deux")).toEqual({ from: 690, to: 840 });
    expect(time("en fin de matinée")).toEqual({ from: 600, to: 780 });
  });

  it("rien de précis : pas de souhait", () => {
    expect(spokenWish("le plus tôt possible", now)).toBeNull();
    expect(spokenWish("peu importe", now)).toBeNull();
    expect(spokenWish("", now)).toBeNull();
    expect(spokenWish(12, now)).toBeNull();
  });
});

describe("créneaux pour un souhait (F-425)", () => {
  const hours = [1, 2, 3, 4, 5].flatMap((weekday) => [
    { weekday, start: "08:00", end: "12:00" },
    { weekday, start: "13:30", end: "18:00" },
  ]);
  const search = (wish: string | null, busy: { start: Date; end: Date }[] = []) =>
    secretarySlots({
      hours,
      absences: [{ startsOn: "2027-01-18", endsOn: "2027-01-18" }],
      busy,
      now,
      durationMinutes: 60,
      wish: spokenWish(wish, now),
    });
  const iso = (found: { slots: Date[] }) => found.slots.map((s) => s.toISOString());

  it("jeudi matin : plusieurs heures le même matin", () => {
    const found = search("jeudi matin");
    expect(found.wished).toBe(true);
    expect(iso(found)).toEqual([
      "2027-01-14T07:00:00.000Z",
      "2027-01-14T08:00:00.000Z",
      "2027-01-14T09:00:00.000Z",
    ]);
  });

  it("une heure précise : la plus proche d'abord retenue", () => {
    const found = search("jeudi vers dix heures", [
      { start: new Date("2027-01-14T09:00:00Z"), end: new Date("2027-01-14T10:00:00Z") },
    ]);
    // 10 h est pris : 9 h et 11 h, qui l'entourent.
    expect(iso(found)).toEqual(["2027-01-14T08:00:00.000Z", "2027-01-14T10:00:00.000Z"]);
    expect(found.wished).toBe(true);
  });

  it("semaine prochaine : congés sautés, matin et après-midi", () => {
    const found = search("la semaine prochaine");
    expect(iso(found)).toEqual([
      "2027-01-19T07:00:00.000Z",
      "2027-01-19T12:30:00.000Z",
      "2027-01-20T07:00:00.000Z",
    ]);
  });

  it("jour fermé ou complet : les créneaux les plus proches, et c'est dit", () => {
    const saturday = search("samedi matin");
    expect(saturday.wished).toBe(false);
    // Lundi 18 est un congé : mardi 19 au matin.
    expect(iso(saturday)[0]).toBe("2027-01-19T07:00:00.000Z");
    expect(secretarySlotsResult(saturday)).toMatch(/^Rien de libre au moment demandé/);
    const full = search("jeudi matin", [
      { start: new Date("2027-01-14T07:00:00Z"), end: new Date("2027-01-14T11:00:00Z") },
    ]);
    expect(full.wished).toBe(false);
    expect(iso(full)[0]).toBe("2027-01-14T12:30:00.000Z");
  });

  it("sans souhait : comme avant, trois créneaux", () => {
    const found = search(null);
    expect(found.wished).toBeNull();
    expect(found.slots).toHaveLength(3);
    expect(secretarySlotsResult(found)).toContain("(code 2027-01-1");
  });

  it("jour férié : rien ce jour-là, même demandé ; les plus proches ensuite", () => {
    // Mercredi 24 mars 2027 : le lundi 29 est le lundi de Pâques.
    const easter = (wish: string | null) => {
      const from = new Date("2027-03-24T09:30:00Z");
      return secretarySlots({
        hours,
        absences: [],
        busy: [],
        now: from,
        durationMinutes: 60,
        wish: spokenWish(wish, from),
        count: 8,
      });
    };
    const days = (found: { slots: Date[] }) => [
      ...new Set(found.slots.map((s) => s.toISOString().slice(0, 10))),
    ];
    expect(days(easter(null))).not.toContain("2027-03-29");
    const monday = easter("lundi");
    expect(monday.wished).toBe(false);
    expect(days(monday)[0]).toBe("2027-03-30");
  });

  it("sans horaires : prendre un message", () => {
    const found = secretarySlots({
      hours: [],
      absences: [],
      busy: [],
      now,
      durationMinutes: 60,
      wish: spokenWish("jeudi", now),
    });
    expect(secretarySlotsResult(found)).toMatch(/prends un message/);
  });
});

describe("la personne qui appelle (F-425)", () => {
  it("client connu : prénom, chantier, passage, rendez-vous et message en attente", () => {
    const caller = parseSecretaryCaller({
      prenom: "Paul",
      chantier: {
        titre: "Faïence de la cuisine",
        statut: "en_cours",
        passage: "2027-01-14T08:00:00Z",
      },
      rendez_vous: "2027-01-15T10:00:00Z",
      message: { motif: "Demande quand finissent les travaux", date: "2027-01-11T15:00:00Z" },
    });
    expect(caller.firstName).toBe("Paul");
    expect(caller.visitAt?.toISOString()).toBe("2027-01-15T10:00:00.000Z");
    expect(caller.text).toBe(
      "Prénom : Paul. Chantier : « Faïence de la cuisine » (travaux en cours). Prochain passage prévu : jeudi quatorze janvier à neuf heures. Rendez-vous déjà pris par téléphone : vendredi quinze janvier à onze heures. Message déjà transmis à l'artisan le lundi onze janvier, encore sans réponse : « Demande quand finissent les travaux ».",
    );
  });

  it("inconnu ou réponse inattendue : rien", () => {
    expect(parseSecretaryCaller(null)).toEqual({ firstName: "", visitAt: null, text: "" });
    expect(parseSecretaryCaller({ chantier: "x", rendez_vous: "bientôt" }).text).toBe("");
  });

  it("date du jour et réponses des outils, en toutes lettres", () => {
    expect(todaySpoken(now)).toBe("mardi douze janvier, dix heures trente");
    const at = new Date("2027-01-15T10:00:00Z");
    expect(secretaryChangedResult({ change: "deplace", at, callerSms: true })).toContain(
      "déplacé au vendredi quinze janvier à onze heures",
    );
    expect(secretaryChangedResult({ change: "annule", at, callerSms: false })).toContain(
      "Ne parle pas de SMS",
    );
  });
});
