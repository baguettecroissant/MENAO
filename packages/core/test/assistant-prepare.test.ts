import { describe, expect, it } from "vitest";
import type { AgendaItem } from "../src/agenda";
import {
  adviceSlots,
  departureSaid,
  fillShiftReply,
  parseAgentTrust,
  parsePreparations,
  parseReviewPoints,
  preparationSaid,
  quoteReviewPoints,
  requestAdvice,
  type RequestFacts,
  reviewFingerprint,
  type ReviewLine,
  safeToSendAlone,
  shiftForAbsence,
  slotContext,
} from "../src/assistant-prepare";

const HOURS = [1, 2, 3, 4, 5].flatMap((weekday) => [
  { weekday: weekday as 1, start: "08:00", end: "12:00" },
  { weekday: weekday as 1, start: "13:30", end: "18:30" },
]);
const item = (over: Partial<AgendaItem>): AgendaItem => ({
  id: "a",
  kind: "chantier",
  start: "2027-01-04T07:00:00Z",
  durationMinutes: 540,
  title: "Cuisine",
  place: "06000 Nice",
  chantierId: "c",
  ...over,
});
// Mercredi 30 décembre 2026, 10 h à Paris.
const now = new Date("2026-12-30T09:00:00Z");

describe("confiance", () => {
  it("demande tout au départ, sauf le rappel que MENAO envoie déjà", () => {
    const trust = parseAgentTrust({ confiance: {}, delai: 10 });
    expect(trust?.seule).toEqual({
      rappel: true,
      retard: false,
      reponse: false,
      nouvelles: false,
      relance: false,
      creneaux: false,
    });
    expect(
      parseAgentTrust({ confiance: { rappel: false, relance: true }, delai: 30 }),
    ).toMatchObject({
      seule: { rappel: false, relance: true },
      delai: 30,
    });
    expect(parseAgentTrust({ confiance: { relance: "true" }, delai: 7 })).toMatchObject({
      seule: { relance: false },
      delai: 10,
    });
  });
  it("se tait sur une base pas encore à jour", () => {
    expect(parseAgentTrust({ matin: true })).toBeNull();
    // Fermé tant que la base ne dit pas le contraire.
    expect(parseAgentTrust({ confiance: {} })?.ouverte).toBe(false);
    expect(parseAgentTrust({ confiance: {}, seule_ouverte: true })?.ouverte).toBe(true);
    expect(parsePreparations(null)).toBeNull();
  });
});

describe("ce qui est prêt", () => {
  it("ignore une ligne illisible et garde le texte corrigé", () => {
    const board = parsePreparations({
      pretes: [
        {
          id: "1",
          geste: "relance",
          statut: "prete",
          view: { titre: "T", texte: "A" },
          texte: "B",
        },
        { id: "2", geste: "inconnu", view: { titre: "T" } },
      ],
      proposition: { geste: "relance", nombre: 12 },
    });
    expect(board?.pretes).toHaveLength(1);
    expect(board?.pretes[0]?.texte).toBe("B");
    expect(board?.proposition).toEqual({ geste: "relance", nombre: 12 });
  });
  it("dit quand ça part", () => {
    expect(departureSaid("2026-12-30T09:10:00Z", now)).toBe("dans 10 min");
    expect(departureSaid("2026-12-30T08:59:00Z", now)).toBe("dans 1 min");
    expect(departureSaid("2026-12-31T07:00:00Z", now)).toBe("demain à 8 h");
    expect(departureSaid("2027-01-04T07:00:00Z", now)).toBe("lundi 4 janvier à 8 h");
  });
});

describe("avis sur une demande", () => {
  it("lit l'année du logement dans les mots du client", () => {
    const advice = requestAdvice(
      { ...facts, annee: null, description: "Salle de bain à refaire, logement de 1985" },
      [],
    );
    expect(advice.raisons.some((r) => r.texte.startsWith("Logement de 1985"))).toBe(true);
  });
  const facts: RequestFacts = {
    km: 9,
    horsZone: false,
    urgence: false,
    budget: "5000_15000",
    size: null,
    jobRange: { minCents: 0, maxCents: null },
    signedCents: [820000, 940000],
    description: "Refaire la salle de bain",
    annee: 1985,
  };
  it("propose trois jours différents et dit pourquoi ils vont bien", () => {
    const items = ["04", "05", "06"].map((d) =>
      item({ id: d, start: `2027-01-${d}T07:00:00Z`, durationMinutes: 480 }),
    );
    const slots = adviceSlots({ hours: HOURS, absences: [], items, now });
    expect(slots).toHaveLength(3);
    expect(new Set(slots.map((s) => s.debut.slice(0, 10))).size).toBe(3);
    expect(slots.map((s) => s.debut)).toEqual([...slots.map((s) => s.debut)].sort());
    expect(slotContext(new Date("2027-01-04T16:00:00Z"), items)).toBe("Après votre journée à Nice");
    expect(slotContext(new Date("2027-01-08T07:00:00Z"), items)).toBe("Votre matinée est libre");
  });
  it("conseille de la prendre, avec des raisons calculées", () => {
    const { conseil, raisons } = requestAdvice(facts, [
      { debut: "2026-12-31T07:00:00Z", detail: "" },
    ]);
    expect(conseil).toBe("prendre");
    expect(raisons.map((r) => r.texte)).toEqual([
      "À 9 km, et votre premier créneau libre est jeudi 31 décembre à 8 h",
      "Le budget correspond : 2 de vos derniers devis signés sont dans cette fourchette",
      "Logement de 1985 : parlez du repérage amiante avant la dépose",
    ]);
  });
  it("reste prudente hors zone, hors taille ou sans créneau", () => {
    const slot = [{ debut: "2026-12-31T07:00:00Z", detail: "" }];
    expect(requestAdvice({ ...facts, horsZone: true }, slot).conseil).toBe("regarder");
    expect(
      requestAdvice({ ...facts, jobRange: { minCents: 1500000, maxCents: null } }, slot).conseil,
    ).toBe("regarder");
    expect(requestAdvice(facts, []).conseil).toBe("regarder");
  });
  it("dit un budget serré sans rien inventer", () => {
    const tight = requestAdvice({ ...facts, budget: "1000_5000" }, []).raisons.map((r) => r.texte);
    expect(tight.some((r) => r.startsWith("Budget serré"))).toBe(true);
    const unknown = requestAdvice({ ...facts, signedCents: [] }, []).raisons.map((r) => r.texte);
    expect(unknown.some((r) => /budget/i.test(r))).toBe(false);
  });
});

describe("travaux décalés", () => {
  const week = ["04", "05", "06", "07", "08"].map((d) => ({
    id: d,
    date: `2027-01-${d}`,
    start: "08:00",
    end: "17:00",
  }));
  const base = { absences: [], team: ["enzo"], others: [], today: "2026-12-30" };
  it("reprend le lendemain et finit un jour ouvré plus tard", () => {
    const shift = shiftForAbsence({ ...base, slots: week, absent: ["2027-01-04"] });
    expect(shift?.slots.map((s) => s.date)).toEqual([
      "2027-01-05",
      "2027-01-06",
      "2027-01-07",
      "2027-01-08",
      "2027-01-11",
    ]);
    expect(shift?.reprise).toBe("2027-01-05");
    expect(shift?.plan.fin).toBe("2027-01-11");
    expect(shift?.plan.apres.map((d) => d.etat)).toEqual([
      "libere",
      "travail",
      "travail",
      "travail",
      "travail",
      "ajoute",
    ]);
  });
  it("montre les jours qui changent, même au milieu d'un long chantier", () => {
    const long = ["2026-12-30", "2026-12-31"].flatMap((date) =>
      week.slice(0, 1).map((w) => ({ ...w, date })),
    );
    const shift = shiftForAbsence({ ...base, slots: [...long, ...week], absent: ["2027-01-04"] });
    expect(shift?.plan.apres.map((d) => d.date.slice(8))).toEqual([
      "04",
      "05",
      "06",
      "07",
      "08",
      "11",
    ]);
  });
  it("laisse les jours d'avant à leur place", () => {
    const shift = shiftForAbsence({ ...base, slots: week, absent: ["2027-01-07"] });
    expect(shift?.slots.map((s) => s.date)).toEqual(["2027-01-08", "2027-01-11"]);
    expect(shift?.plan.avant.filter((d) => d.etat === "travail")).toHaveLength(5);
  });
  it("voit qu'un autre chantier a besoin des mêmes personnes", () => {
    const others = [{ title: "Terrasse", dates: ["2027-01-11"], team: ["enzo"] }];
    const absent = ["2027-01-04"];
    expect(shiftForAbsence({ ...base, slots: week, absent, others })?.conflict).toBe("Terrasse");
    expect(
      shiftForAbsence({
        ...base,
        slots: week,
        absent,
        others: others.slice(0, 1).map((o) => ({ ...o, team: ["lea"] })),
      })?.conflict,
    ).toBeNull();
  });
  it("ne décale rien si personne ne devait venir", () => {
    expect(shiftForAbsence({ ...base, slots: week, absent: ["2027-01-12"] })).toBeNull();
  });
  it("pose les vraies dates dans la réponse", () => {
    expect(
      fillShiftReply("Reprise {reprise}, fin {fin}.", { reprise: "2027-01-05", fin: "2027-01-11" }),
    ).toBe("Reprise mardi 5 janvier, fin lundi 11 janvier.");
  });
});

describe("réponse partie seule", () => {
  const facts = "Visite le mardi 5 janvier à 14 h. Devis 1 562,00 € TTC.";
  it("n'accepte que des chiffres connus", () => {
    expect(safeToSendAlone("Oui, la visite est bien mardi 5 à 14 h.", facts)).toBe(true);
    expect(safeToSendAlone("Le devis est de 1 562 €.", facts)).toBe(true);
    expect(safeToSendAlone("Oui, à 15 h.", facts)).toBe(false);
    expect(safeToSendAlone("Je vous fais 200 € de remise.", facts)).toBe(false);
  });
  it("refuse un lien ou une adresse", () => {
    expect(safeToSendAlone("Voir https://exemple.fr", facts)).toBe(false);
    expect(safeToSendAlone("Écrivez à a@b.fr", facts)).toBe(false);
  });
});

describe("relecture du devis", () => {
  const line = (over: Partial<ReviewLine>): ReviewLine => ({
    type: "main_oeuvre",
    designation: "Pose WC suspendu",
    description: null,
    quantityMilli: 4000,
    unit: "h",
    unitPriceHtCents: 5500,
    vatRateBp: 2000,
    ...over,
  });
  const past = [
    { sentOn: "2026-11-02", lines: [line({ quantityMilli: 5500 })] },
    { sentOn: "2026-05-02", lines: [line({ quantityMilli: 9000 })] },
  ];
  const input = { past, annee: 1990, thisYear: 2026, clientFirstName: "Nicolas" };
  it("compare au dernier devis envoyé", () => {
    const [point, ...rest] = quoteReviewPoints({
      ...input,
      lines: [line({ quantityMilli: 4000 })],
    });
    expect(rest).toHaveLength(0);
    expect(point?.detail).toContain("vous aviez compté 5 h 30");
    expect(point?.fix).toEqual({ kind: "quantite", line: 0, quantityMilli: 5500 });
    expect(quoteReviewPoints({ ...input, lines: [line({ quantityMilli: 5000 })] })).toHaveLength(0);
  });
  it("signale un prix très en dessous de l'habitude", () => {
    const [point] = quoteReviewPoints({
      ...input,
      lines: [line({ quantityMilli: 6000, unitPriceHtCents: 3000 })],
    });
    expect(point?.fix).toEqual({ kind: "prix", line: 0, unitPriceHtCents: 5500 });
  });
  it("demande l'âge du logement pour une TVA réduite", () => {
    const lines = [line({ designation: "Autre", vatRateBp: 1000 })];
    expect(quoteReviewPoints({ ...input, lines })).toHaveLength(0);
    expect(quoteReviewPoints({ ...input, annee: null, lines })[0]?.fix?.kind).toBe("question");
    expect(quoteReviewPoints({ ...input, annee: 2025, lines })[0]?.fix).toBeNull();
  });
  it("refuse un prix ou une ligne inventés par le modèle", () => {
    const lines = [line({})];
    const points = parseReviewPoints(
      [
        {
          titre: "Finition",
          detail: "Qui peint ?",
          ligne: 1,
          correction: "precision",
          texte: "Peinture non comprise",
        },
        { titre: "Ligne absente", detail: "Rien", ligne: 9, correction: "precision", texte: "x" },
        { titre: "Prix", detail: "Comptez 300 € de plus", ligne: 1 },
      ],
      lines,
    );
    expect(points.map((p) => p.fix)).toEqual([
      { kind: "precision", line: 0, texte: "Peinture non comprise" },
      null,
    ]);
  });
  it("ne redemande rien si les lignes n'ont pas changé", () => {
    const a = [line({})];
    expect(reviewFingerprint(a)).toBe(reviewFingerprint([line({ unitPriceHtCents: 1 })]));
    expect(reviewFingerprint(a)).not.toBe(reviewFingerprint([line({ quantityMilli: 1 })]));
  });
});

describe("ligne du journal", () => {
  const view = { de: "", titre: "Je préviens Camille", dit: "", client: "Inès" };
  const said = (geste: "creneaux" | "relance" | "retard" | "devis", extra = {}) =>
    preparationSaid({ geste, statut: "partie", view: { ...view, ...extra } });
  it("dit ce qui est parti, et ce qui va partir", () => {
    expect(said("creneaux", { creneaux: [{ debut: "", detail: "" }] })).toBe(
      "Créneau envoyé à Inès",
    );
    expect(said("relance")).toBe("Relance envoyée à Inès");
    expect(preparationSaid({ geste: "relance", statut: "programmee", view })).toBe(
      "Relance pour Inès",
    );
    expect(said("devis")).toBe("Devis d'Inès relu");
    expect(said("retard")).toBe("Je préviens Camille");
  });
});

describe("retours des premiers essais", () => {
  it("propose un matin et un après-midi", () => {
    const hours = adviceSlots({ hours: HOURS, absences: [], items: [], now }).map((s) =>
      Number(s.debut.slice(11, 13)),
    );
    expect(hours.some((h) => h < 12)).toBe(true);
    expect(hours.some((h) => h >= 12)).toBe(true);
  });
  it("laisse deux chantiers déjà menés les mêmes jours continuer ensemble", () => {
    const slots = ["2027-01-04", "2027-01-05"].map((date, i) => ({
      id: String(i),
      date,
      start: "08:00",
      end: "17:00",
    }));
    const shift = (dates: string[]) =>
      shiftForAbsence({
        slots,
        absent: ["2027-01-04"],
        absences: [],
        team: [],
        others: [{ title: "Colonne", dates, team: [] }],
        today: "2026-12-30",
      })?.conflict;
    expect(shift(["2027-01-05", "2027-01-06"])).toBeNull();
    expect(shift(["2027-01-06"])).toBe("Colonne");
  });
  it("coupe un détail trop long à la fin d'une phrase", () => {
    const long = `${"Le devis ne dit pas qui évacue les terres du chantier. ".repeat(6)}`;
    const [point] = parseReviewPoints(
      [{ titre: "Les terres ?", detail: long, ligne: null, correction: "aucune", texte: null }],
      [],
    );
    expect(point?.detail.endsWith("chantier.")).toBe(true);
    expect(point?.detail.length).toBeLessThanOrEqual(260);
  });
});
