import { describe, expect, it } from "vitest";
import { parisDateTime } from "../src/agenda";
import {
  EXAMPLE_IDS,
  exampleAgendaItems,
  exampleLibrary,
  exampleRequests,
} from "../src/space-examples";
import {
  EXAMPLE_AGENT_IDEAS,
  exampleAgentNext,
  exampleAgentReplies,
} from "../src/space-examples-agent";

/** Une semaine heure par heure ou presque : week-end, vendredi, soir, changement d'année. */
const MOMENTS = Array.from(
  { length: 9 * 8 },
  (_, i) => new Date(Date.UTC(2026, 11, 28, i * 3, 20)),
);
const FORMATION = new Date("2027-01-04T09:30:00Z");

describe("assistante de l'espace d'exemples (F-426)", () => {
  it("prépare toutes ses réponses quel que soit le moment de la démonstration", () => {
    for (const now of MOMENTS) {
      const replies = exampleAgentReplies(now);
      for (const idea of EXAMPLE_AGENT_IDEAS) expect(replies[idea]).toBeDefined();
      for (const [question, reply] of Object.entries(replies)) {
        // Rien d'incomplet, aucun numéro à toucher, aucune suite sans réponse.
        expect(reply.answer, question).not.toMatch(/undefined|null|NaN|Invalid/);
        expect(reply.answer, question).not.toMatch(/\d{2}[ .]\d{2}[ .]\d{2}[ .]\d{2}/);
        for (const next of reply.next) expect(replies[next], next).toBeDefined();
      }
    }
  });

  it("s'appuie sur les écrans d'exemple", () => {
    const replies = exampleAgentReplies(FORMATION);
    expect(replies["Quel est mon prochain rendez-vous ?"]?.answer).toMatch(
      /^Demain à 10 h, visite chez Marc Fabre.*Cagnes-sur-Mer/,
    );
    expect(replies["Qui m'a appelé depuis hier ?"]?.answer).toContain(
      "Sophie Lambert (Antibes), urgent",
    );
    expect(replies["Relance mes devis sans réponse"]?.answer).toMatch(/1\s861,20\s€/);
    // 840 € signés, 30 % d'acompte payés.
    expect(replies["Qui ne m'a pas encore payé ?"]?.answer).toMatch(/Claire Besson.*588\s€/);
    // DPGF d'exemple : 7 postes chiffrés sur 8, 12 ml de cuivre de plus à 25,65 €.
    expect(replies["Où en est mon appel d'offres ?"]?.answer).toMatch(
      /salles de bains est à rendre mercredi 13 janvier, dans 9 jours\. 7 postes sur 8.*calorifugeage des réseaux.*307,80\s€ HT de plus/s,
    );
    // Bibliothèque d'exemple : 607,70 € et 4 h par WC suspendu.
    const toilet = exampleLibrary(FORMATION).components.find(
      (c) => c.kind === "heures" && c.label === "Pose et raccordement",
    );
    expect(toilet?.quantity_milli).toBe(4_000);
    expect(replies["Combien je facture quatre WC suspendus ?"]?.answer).toMatch(
      /^607,70\s€ HT.*4 h.*2\s430,80\s€ HT et 16 h/,
    );
    expect(replies["Résume-moi ma dernière demande"]?.ouvrir).toEqual([
      {
        ecran: "demande",
        id: EXAMPLE_IDS.demandeFuite,
        titre: exampleRequests(FORMATION)[1]?.summary,
      },
    ]);
  });

  it("propose des créneaux libres et bloque un vendredi à venir", () => {
    for (const now of MOMENTS) {
      const replies = exampleAgentReplies(now);
      const slots = replies["Propose-lui deux créneaux de visite"]?.actions[0]?.args
        .creneaux as string[];
      expect(slots).toHaveLength(2);
      const busy = exampleAgendaItems(now, new Date(now.getTime() + 12 * 86_400_000), now).map(
        (item) => Date.parse(item.start),
      );
      for (const slot of slots) expect(busy).not.toContain(Date.parse(slot));
      const block = replies["Bloque vendredi après-midi"]?.actions[0];
      expect(block?.direct).toBe(true);
      const day = String(block?.args.date);
      expect(new Date(`${day}T12:00:00Z`).getUTCDay()).toBe(5);
      expect(day > parisDateTime(now).date).toBe(true);
    }
  });

  it("demande confirmation avant d'écrire à quelqu'un", () => {
    const replies = exampleAgentReplies(FORMATION);
    const direct = Object.values(replies)
      .flatMap((r) => r.actions)
      .filter((a) => a.direct)
      .map((a) => a.kind);
    expect(direct.sort()).toEqual(["bloquer", "depense", "rappel", "retenir"]);
  });

  it("enchaîne sur la suite, puis sur ce qui n'a pas été montré", () => {
    const replies = exampleAgentReplies(FORMATION);
    const [first = ""] = EXAMPLE_AGENT_IDEAS;
    const reply = replies[first];
    if (!reply) throw new Error("réponse attendue");
    const next = exampleAgentNext(reply, new Set([first]));
    expect(next).toHaveLength(3);
    expect(next[0]).toBe("Demande-lui une photo du chauffe-eau");
    expect(next).not.toContain(first);
    expect(exampleAgentNext(reply, new Set(Object.keys(replies)))).toEqual([]);
  });
});
