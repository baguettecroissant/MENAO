import { describe, expect, it } from "vitest";
import {
  checkedChantierAnswer,
  clientChantierFacts,
  chantierSuggestions,
  parseClientAssistant,
  type ClientChantierInput,
} from "../src/chantier-answer";

const NOW = new Date("2026-12-30T15:00:00Z");
const base: ClientChantierInput = {
  title: "Salle de bain : douche",
  status: "en_cours",
  company: "Haddad Plomberie",
  artisan: "Karim",
  place: "Nice",
  visitAt: "2026-12-01T09:00:00Z",
  startAt: "2026-12-25T07:00:00Z",
  finishedAt: null,
  workDays: ["2027-01-05T07:00:00Z", "2026-12-31T07:00:00Z", "2026-12-31T12:00:00Z"],
  updates: [{ at: "2026-12-29T17:00:00Z", text: "Receveur posé.\nJoints demain." }],
  photos: ["2026-12-29T17:00:00Z", "2026-12-28T17:00:00Z"],
  quote: {
    number: "DEVIS-2026-0008",
    signedAt: "2026-12-10T10:00:00Z",
    validUntil: "2027-03-09",
    durationDays: 10,
    totalTtcCents: 570240,
    lines: [
      { title: "Dépose de la baignoire", detail: null, quantity: "1 forfait" },
      { title: "Faïence murale", detail: "Pose collée", quantity: "12 m²" },
    ],
    options: [{ title: "Sèche-serviettes", detail: null, quantity: "1 unité" }],
    note: null,
  },
  amendments: [{ number: 1, status: "envoye", totalTtcCents: 33000 }],
  money: null,
  reserves: null,
};

describe("faits montrés à l'assistante", () => {
  const facts = clientChantierFacts(base, NOW);
  it("dit où en est le chantier, les jours à venir et ce que comprend le devis", () => {
    expect(facts).toContain("Où il en est : travaux en cours.");
    expect(facts).toContain("Travaux commencés : vendredi 25 décembre.");
    expect(facts).toContain("jeudi 31 décembre, mardi 5 janvier.");
    expect(facts).toContain("Dernier jour prévu : mardi 5 janvier.");
    expect(facts).toContain("Aucuns travaux posés à l'agenda : mercredi 30 décembre, vendredi 1");
    expect(facts).toContain("- Faïence murale (12 m²) : Pose collée");
    expect(facts).toContain("PAS compris dans le devis ni dans son prix :\n- Sèche-serviettes");
    expect(facts.indexOf("Sèche-serviettes")).toBeGreaterThan(facts.indexOf("PAS compris"));
    expect(facts).toContain("Avenant 1");
    expect(facts).toContain("Receveur posé. Joints demain.");
    expect(facts).toContain("Photos dans le suivi : 2, la dernière mardi 29 décembre.");
  });
  it("tait une visite passée, et dit qu'aucun jour n'est posé", () => {
    expect(facts).not.toContain("Visite prévue");
    const none = clientChantierFacts({ ...base, workDays: [], status: "devis_signe" }, NOW);
    expect(none).toContain("Aucun jour de travaux à venir");
  });
});

describe("réponse vérifiée", () => {
  const facts = clientChantierFacts(base, NOW);
  const say = (reponse: string, sait = true) => checkedChantierAnswer({ sait, reponse }, facts);
  it("laisse passer ce qui est dans les faits", () => {
    expect(say("Le devis est de 5 702,40 € TTC et comprend 12 m² de faïence.")).toContain("12 m²");
    expect(say("L'équipe revient jeudi 31 décembre, puis mardi 5 janvier.")).toBeTruthy();
  });
  it("refuse un jour sans sa date, et un nombre qui change d'unité", () => {
    expect(say("L'équipe revient lundi matin.")).toBeNull();
    expect(say("L'équipe revient demain.")).toBeNull();
    expect(say("L’équipe passe aujourd’hui.")).toBeNull();
    expect(say("Ce sera la semaine prochaine.")).toBeNull();
    expect(say("Il reste 5 jours de travaux.")).toBeNull();
    expect(say("Il reste deux semaines de travaux.")).toBeNull();
    expect(say("Le devis comprend 10 m² de faïence.")).toBeNull();
    expect(say("Encore une semaine de travaux.")).toBeNull();
  });
  it("accepte les nombres en lettres, l'année et ce qui se vérifie", () => {
    expect(say("Il reste deux jours de travaux, jusqu'au mardi 5 janvier 2027.")).toBeTruthy();
    expect(say("La durée annoncée est de dix jours.")).toBeTruthy();
    expect(say("Rien n'est à payer aujourd'hui.")).toBeTruthy();
    expect(say("L'équipe n'est pas prévue aujourd'hui.")).toBeTruthy();
    expect(say("L'équipe arrive en général vers 8 h.")).toBeTruthy();
    const here = clientChantierFacts({ ...base, workDays: ["2026-12-30T07:00:00Z"] }, NOW);
    expect(
      checkedChantierAnswer({ sait: true, reponse: "L'équipe est attendue aujourd'hui." }, here),
    ).toBeTruthy();
  });
  it("refuse un chiffre, un lien ou une promesse qui n'y est pas", () => {
    expect(say("Ce sera fini le 12 janvier.")).toBeNull();
    expect(say("Il reste 4 000 € à payer.")).toBeNull();
    expect(say("L'équipe revient lundi 5 janvier.")).toBeNull();
    expect(say("Il reste 12 € à payer.")).toBeNull();
    expect(say("Karim vous fera une remise.")).toBeNull();
    expect(say("Regardez www.exemple.fr")).toBeNull();
  });
  it("se tait quand elle ne sait pas, ou devant une réponse illisible", () => {
    expect(say("Je ne sais pas.", false)).toBeNull();
    expect(checkedChantierAnswer(null, facts)).toBeNull();
    expect(checkedChantierAnswer({ sait: true }, facts)).toBeNull();
    expect(say("a".repeat(901))).toBeNull();
  });
});

describe("page du client", () => {
  it("lit l'assistante, ses échanges, et rien tant qu'elle est éteinte", () => {
    expect(parseClientAssistant(null)).toBeNull();
    const a = parseClientAssistant({
      assistant: null,
      entreprise: "Haddad Plomberie",
      questions: [
        { id: "q1", question: "Quand ?", reponse: null, transmise: true, le: "2026-12-30" },
        { question: "sans identifiant" },
      ],
    });
    expect(a?.who.name).toBe("Manon");
    expect(a?.questions).toEqual([
      { id: "q1", question: "Quand ?", answer: null, forwarded: true, at: "2026-12-30" },
    ]);
  });
  it("propose des questions selon l'étape", () => {
    expect(chantierSuggestions("devis_envoye")).toContain("compris");
    expect(chantierSuggestions("en_cours")[0]).toBe("fin");
    expect(chantierSuggestions("receptionne")).toContain("reste");
    expect(chantierSuggestions("rdv_planifie")).toEqual(["suite"]);
    expect(chantierSuggestions("cloture")).toEqual(["compris"]);
    expect(chantierSuggestions("annule")).toEqual([]);
  });
});
