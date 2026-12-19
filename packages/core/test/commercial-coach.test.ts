import { describe, expect, it } from "vitest";
import {
  arrangeActions,
  coachCostCents,
  formatFrenchPhone,
  isPublicHttpsUrl,
  nextActions,
  normalizeFrenchPhone,
  isPremiumFrenchPhone,
  pageMentionsName,
  pageMentionsPhone,
  parseObjectionAnswer,
  parseWeeklyTips,
} from "../src/commercial-coach";

const now = new Date("2027-02-11T09:00:00Z");
const endOfDay = new Date("2027-02-11T22:59:59Z");

describe("prochaine meilleure action", () => {
  const input = {
    now,
    endOfDay,
    alerts: [
      {
        kind: "lien" as const,
        subject: "lien:1",
        entreprise: "Paillon",
        phone: null,
        at: "2027-02-08T10:00:00Z",
        steps: [],
      },
      {
        kind: "bloque" as const,
        subject: "bloque:2",
        entreprise: "Thermo",
        phone: "+33600000001",
        at: "2027-02-08T10:00:00Z",
        steps: ["decennale"],
      },
      {
        kind: "fin_essai" as const,
        subject: "fin_essai:3",
        entreprise: "Oliviers",
        phone: "+33600000002",
        at: "2027-02-12T10:00:00Z",
        steps: [],
      },
    ],
    day: [
      {
        id: "r1",
        kind: "rdv",
        nom: "Carrelages",
        phone: null,
        next_action_at: "2027-02-11T13:30:00Z",
      },
      { id: "r0", kind: "rdv", nom: "Passé", phone: null, next_action_at: "2027-02-11T06:00:00Z" },
      {
        id: "p1",
        kind: "relance",
        nom: "Riquier",
        phone: null,
        next_action_at: "2027-02-10T08:00:00Z",
      },
      {
        id: "p2",
        kind: "relance",
        nom: "Demain",
        phone: null,
        next_action_at: "2027-02-12T08:00:00Z",
      },
    ],
  };

  it("fin d'essai, rendez-vous, bloqué, relance, lien, puis la tournée", () => {
    expect(nextActions(input).map((a) => a.key)).toEqual([
      "fin_essai:3",
      "rdv:r1",
      "bloque:2",
      "relance:p1",
      "lien:1",
      "tournee",
    ]);
  });

  it("« C'est fait » retire, « Autre chose d'abord » remet avant la tournée", () => {
    const arranged = arrangeActions(nextActions(input), {
      done: ["rdv:r1"],
      later: ["fin_essai:3", "tournee"],
    });
    expect(arranged.map((a) => a.key)).toEqual([
      "bloque:2",
      "relance:p1",
      "lien:1",
      "fin_essai:3",
      "tournee",
    ]);
  });

  it("sans rien à faire : la tournée", () => {
    expect(nextActions({ now, endOfDay, alerts: [], day: [] }).map((a) => a.kind)).toEqual([
      "tournee",
    ]);
  });
});

describe("objection", () => {
  it("garde deux champs bornés", () => {
    expect(parseObjectionAnswer({ say: "  Je comprends.  ", ask: "Combien ?" })).toEqual({
      say: "Je comprends.",
      ask: "Combien ?",
    });
    expect(parseObjectionAnswer({ say: "x".repeat(400), ask: "?" })).toBeNull();
    expect(parseObjectionAnswer({ say: "Oui" })).toBeNull();
  });
});

describe("numéro", () => {
  it("normalise un numéro français", () => {
    expect(normalizeFrenchPhone("04 93 12 34 56")).toBe("+33493123456");
    expect(normalizeFrenchPhone("+33 (0)4 93")).toBeNull();
    expect(normalizeFrenchPhone("+33 6 12 34 56 78")).toBe("+33612345678");
    expect(formatFrenchPhone("+33493123456")).toBe("04 93 12 34 56");
  });
  it("vérifie que la page cite le numéro et l'entreprise", () => {
    const page = "<p>Chauffage Riquier</p><a href='tel:+33493123456'>04.93.12.34.56</a>";
    expect(pageMentionsPhone(page, "+33493123456")).toBe(true);
    expect(pageMentionsPhone("Tél : +33 4 93 12 34 56", "+33493123456")).toBe(true);
    expect(pageMentionsPhone("04 93 12 34 57", "+33493123456")).toBe(false);
    expect(pageMentionsName(page, ["CHAUFFAGE RIQUIER", null])).toBe(true);
    expect(pageMentionsName(page, ["Thermo Azur"])).toBe(false);
  });
  it("reconnaît le nom sans la forme juridique ni l'ordre exact (ADR 0510)", () => {
    const fiche = "<h1>Azur Plomberie</h1><p>Plombier à Antibes, dépannage 7j/7</p>";
    expect(pageMentionsName(fiche, ["SARL AZUR PLOMBERIE"])).toBe(true);
    expect(pageMentionsName(fiche, ["EURL PLOMBERIE DU LITTORAL"])).toBe(false);
    expect(pageMentionsName("Delta Plomberie, Antibes", ["DELTA PLOMBERIE ELECTRICITE 06"])).toBe(
      true,
    );
    expect(pageMentionsName("Plomberie à Nice", ["SAS DE LA"])).toBe(false);
  });
  it("écarte les numéros surtaxés, garde les numéros gratuits", () => {
    expect(isPremiumFrenchPhone("+33899123456")).toBe(true);
    expect(isPremiumFrenchPhone("+33826123456")).toBe(true);
    expect(isPremiumFrenchPhone("+33800123456")).toBe(false);
    expect(isPremiumFrenchPhone("+33493123456")).toBe(false);
  });
  it("n'accepte que des pages https publiques", () => {
    expect(isPublicHttpsUrl("https://chauffage-riquier.fr/contact")).toBe(true);
    expect(isPublicHttpsUrl("http://chauffage-riquier.fr")).toBe(false);
    expect(isPublicHttpsUrl("https://127.0.0.1/")).toBe(false);
    expect(isPublicHttpsUrl("https://intranet.local/")).toBe(false);
  });
});

describe("conseils du lundi", () => {
  it("trois au plus, chacun avec sa source", () => {
    const tip = {
      title: "Le matin",
      text: "Vos inscriptions viennent avant 10 h.",
      source: "Mardi",
    };
    expect(parseWeeklyTips([tip, tip, { title: "x" }, tip, tip])).toHaveLength(3);
    expect(parseWeeklyTips("non")).toEqual([]);
  });
});

describe("coûts", () => {
  it("arrondit au centime supérieur", () => {
    expect(coachCostCents("objection", 1)).toBe(1);
    expect(coachCostCents("voix", 10)).toBe(180);
    expect(coachCostCents("numero", 0)).toBe(0);
  });
});
