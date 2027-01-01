import { describe, expect, it } from "vitest";
import {
  parseAssistantCall,
  parseReady,
  readyLeaving,
  type ReadyThing,
  readyWaiting,
  readyWords,
  saysGoodbye,
} from "../src/assistant-call";

const thing = (change: Record<string, unknown>) => ({
  genre: "geste",
  id: "g1",
  kind: "message",
  args: {},
  view: {
    titre: "Message à M. Santini",
    fait: "Message envoyé à M. Santini",
    details: ["Rénovation cuisine"],
    bouton: "Envoyer",
    objet: "Il demande quand vous revenez",
    texte: "Bonjour",
  },
  status: "a_confirmer",
  reversible: false,
  done_at: null,
  part_le: null,
  accorde_le: null,
  depense: null,
  client: "M. Santini",
  ...change,
});
const one = (change: Record<string, unknown>) =>
  parseReady({ appel: "a1", moment: "soir", delai: 10, choses: [thing(change)] })
    ?.choses[0] as ReadyThing;

describe("appel de l'assistante (F-510)", () => {
  it("lit ce qui sonne, et rien d'autre", () => {
    expect(
      parseAssistantCall({
        id: "a1",
        moment: "matin",
        statut: "sonne",
        reste: 31,
        ouverture: "Bonjour Thomas.",
      }),
    ).toEqual({
      id: "a1",
      moment: "matin",
      statut: "sonne",
      reste: 31,
      ouverture: "Bonjour Thomas.",
    });
    expect(parseAssistantCall({ id: "a1", statut: "termine", ouverture: "x" })).toBeNull();
    expect(parseAssistantCall(null)).toBeNull();
  });

  it("raccroche quand elle prend congé, jamais sur une question", () => {
    expect(saysGoodbye("Son message est prêt. Bonne soirée, Thomas.")).toBe(true);
    expect(saysGoodbye("C'est prêt, vous validez d'un toucher. Bonne route.")).toBe(true);
    expect(saysGoodbye("Bonne soirée. Et pour jeudi, je décale ?")).toBe(false);
    expect(saysGoodbye("Vous voulez que je lui souhaite bonne soirée ?")).toBe(false);
    expect(saysGoodbye("La bonne route pour Fabre, c'est par Antibes, puis à gauche au feu.")).toBe(
      false,
    );
    expect(saysGoodbye("C'est noté.")).toBe(false);
  });
});

describe("« C'est prêt », après l'appel", () => {
  it("sépare ce qui attend de ce qui part", () => {
    const pile = parseReady({
      appel: "a1",
      moment: "soir",
      delai: 2,
      choses: [
        thing({}),
        thing({ id: "g2", status: "programmee", part_le: "2027-03-08T18:10:00Z" }),
        thing({ id: "g3", genre: "inconnu" }),
      ],
    });
    expect(pile?.delai).toBe(2);
    expect(readyWaiting(pile).map((c) => c.card.id)).toEqual(["g1"]);
    expect(readyLeaving(pile).map((c) => c.card.id)).toEqual(["g2"]);
    expect(parseReady(null)).toBeNull();
    expect(readyWaiting(null)).toEqual([]);
  });

  it("dit un message par sa raison", () => {
    expect(readyWords(one({}))).toEqual({
      de: "Message à M. Santini",
      titre: "Il demande quand vous revenez",
      dit: "Voici ce que je propose d'écrire. Changez ce que vous voulez.",
      fini: "Message envoyé à M. Santini",
    });
    const bare = one({
      view: {
        titre: "Décaler les travaux",
        fait: "Décalé",
        details: ["De jeudi à vendredi"],
        bouton: "Décaler",
      },
    });
    expect(readyWords(bare)).toMatchObject({
      de: "M. Santini",
      titre: "Décaler les travaux",
      dit: "De jeudi à vendredi",
    });
  });

  it("dit un devis par son chantier et son total, et prévient d'un prix manquant", () => {
    const quote = (a_chiffrer: number) =>
      one({
        genre: "devis",
        kind: "devis",
        view: {
          titre: "Devis de Laurence Petit",
          fait: "Devis écrit",
          details: ["Salle de bain, 6 m²"],
          bouton: "Enregistrer le devis",
          tableau: {
            lignes: [],
            reste: 0,
            a_chiffrer,
            totaux: [
              { nom: "Total HT", valeur: "4 000 €" },
              { nom: "Total TTC", valeur: "4 400 €", fort: true },
            ],
          },
        },
      });
    expect(readyWords(quote(0))).toMatchObject({
      de: "Devis de Laurence Petit",
      titre: "Salle de bain, 4 400 €",
      dit: "Écrit avec vos prix et ce que vous m'avez raconté. Il reste à le relire.",
    });
    expect(readyWords(quote(1)).dit).toContain("Une ligne attend son prix");
    expect(readyWords(quote(3)).dit).toContain("3 lignes attendent leur prix");
  });

  it("dit un achat, et le chantier où il est rangé", () => {
    const buy = (client: string | null) =>
      one({
        genre: "ticket",
        kind: "depense",
        client,
        depense: "d1",
        view: {
          titre: "Noter une dépense",
          fait: "Dépense notée",
          details: ["24 € TTC · Raccords"],
          bouton: "Noter",
        },
      });
    expect(readyWords(buy("M. Morand"))).toMatchObject({
      de: "Achat du jour",
      titre: "24 € TTC · Raccords",
      dit: "Rangé sur le chantier de M. Morand. Il ne manque que le ticket.",
    });
    expect(readyWords(buy(null)).dit).toContain("vos dépenses");
  });
});
