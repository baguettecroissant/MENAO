import { describe, expect, it } from "vitest";
import {
  hearTalk,
  NEW_EAR,
  pickDeviceVoice,
  spokenAnswer,
  spokenText,
  TALK_END_MS,
  TALK_IDLE_MS,
  type TalkHeard,
  visitTopics,
  visitRequest,
  VISIT_WANTS,
} from "../src/agent-voice";
import { spokenEffort } from "../src/space-agent-tools";

/** Joue une suite de niveaux (niveau, durée) et rend chaque changement d'état, avec son instant. */
function listen(parts: readonly (readonly [number, number])[]) {
  let ear = NEW_EAR;
  let at = 0;
  const seen: [TalkHeard, number][] = [];
  for (const [level, duration] of parts) {
    for (let ms = 0; ms < duration; ms += 50) {
      const next = hearTalk(ear, level, 50);
      ear = next.ear;
      at += 50;
      if (seen.at(-1)?.[0] !== next.heard) seen.push([next.heard, at]);
      if (next.heard === "fini" || next.heard === "personne") return seen;
    }
  }
  return seen;
}
const states = (parts: readonly (readonly [number, number])[]) => listen(parts).map(([s]) => s);

describe("hearTalk", () => {
  it("comprend que la phrase est finie après un silence", () => {
    expect(
      states([
        [0.002, 800],
        [0.08, 2000],
        [0.002, 3000],
      ]),
    ).toEqual(["attend", "parle", "fini"]);
  });
  it("laisse chercher un mot : une hésitation ne coupe pas", () => {
    expect(
      states([
        [0.08, 1000],
        [0.002, TALK_END_MS - 200],
        [0.08, 1000],
        [0.002, 3000],
      ]),
    ).toEqual(["attend", "parle", "fini"]);
  });
  it("ne prend pas un choc pour une phrase", () => {
    expect(
      states([
        [0.002, 500],
        [0.4, 100],
        [0.002, 5000],
      ]),
    ).toEqual(["attend"]);
  });
  it("s'arrête quand personne ne parle", () => {
    const seen = listen([[0.002, 60_000]]);
    expect(seen.at(-1)).toEqual(["personne", TALK_IDLE_MS]);
  });
  it("entend la fin d'une phrase malgré le bruit du chantier", () => {
    const seen = listen([
      [0.03, 9000],
      [0.15, 2500],
      [0.03, 4000],
    ]);
    expect(seen.at(-1)?.[0]).toBe("fini");
  });
});

describe("spokenText", () => {
  it("dit les montants, les heures et les unités", () => {
    expect(spokenText("Le devis Martin fait 1\u202f250,50\u00a0€ TTC pour 12\u00a0m².")).toBe(
      "Le devis Martin fait 1250 euros 50 toutes taxes comprises pour 12 mètres carrés.",
    );
    expect(spokenText("Rendez-vous à 9 h 30, puis à 14 h.")).toBe(
      "Rendez-vous à 9 heures 30, puis à 14 heures.",
    );
    expect(spokenText("3 400,00 € HT")).toBe("3400 euros hors taxes.");
  });
  it("dit un numéro de téléphone deux chiffres à la fois", () => {
    expect(spokenText("Appelez le 06 12 34 56 78.")).toBe("Appelez le 06, 12, 34, 56, 78.");
  });
  it("change une liste en phrases et retire ce qui ne se dit pas", () => {
    expect(spokenText("Demain :\n- Mme Roux à 8 h\n- M. Fabre à 14 h\nhttps://exemple.fr")).toBe(
      "Demain : Madame Roux à 8 heures. Monsieur Fabre à 14 heures.",
    );
  });
});

describe("spokenAnswer", () => {
  it("dit une réponse courte en entier, phrase par phrase", () => {
    expect(spokenAnswer("C'est noté. Je préviens Camille.", "Le reste est à l'écran.")).toEqual([
      "C'est noté.",
      "Je préviens Camille.",
    ]);
  });
  it("ne coupe pas un nombre à virgule ou à point", () => {
    expect(spokenAnswer("Il faut 12.5 sacs. Voilà.", "Suite.")).toEqual([
      "Il faut 12.5 sacs.",
      "Voilà.",
    ]);
  });
  it("renvoie à l'écran quand c'est long", () => {
    const long = Array.from(
      { length: 12 },
      (_, i) => `Voici la phrase numéro ${i + 1} de cette réponse.`,
    ).join(" ");
    const said = spokenAnswer(long, "Le reste est à l'écran.");
    expect(said.at(-1)).toBe("Le reste est à l'écran.");
    expect(said.length).toBeLessThan(11);
  });
  it("ne dit rien d'une réponse vide", () => {
    expect(spokenAnswer("", "Suite.")).toEqual([]);
  });
});

describe("pickDeviceVoice", () => {
  const v = (name: string, lang = "fr-FR") => ({ name, lang });
  it("préfère la voix améliorée, du genre de l'assistante", () => {
    const all = [v("Thomas"), v("Audrey"), v("Audrey (Enhanced)"), v("Samantha", "en-US")];
    expect(pickDeviceVoice(all, "f")?.name).toBe("Audrey (Enhanced)");
    expect(pickDeviceVoice(all, "m")?.name).toBe("Thomas");
  });
  it("écarte les voix de fantaisie et garde l'accent de France", () => {
    expect(
      pickDeviceVoice(
        [
          v("Grandma (Français (France))"),
          v("Flo (Français (France))"),
          v("Amélie", "fr-CA"),
          v("Thomas"),
        ],
        "f",
      )?.name,
    ).toBe("Amélie");
    expect(pickDeviceVoice([v("Amélie", "fr-CA"), v("Marie")], "f")?.name).toBe("Marie");
  });
  it("rend null sans voix française", () => {
    expect(pickDeviceVoice([v("Samantha", "en-US")], "f")).toBeNull();
  });
});

describe("visitTopics", () => {
  it("coche ce qui a été dit", () => {
    expect(
      visitTopics("On refait la salle de bain, 6 m², au troisième étage sans ascenseur."),
    ).toEqual(["travaux", "mesures", "acces"]);
    expect(visitTopics("Elle a un budget de 8000 euros et voudrait finir avant mars.")).toEqual([
      "budget",
      "date",
    ]);
    expect(visitTopics("Une douche de cent vingt par quatre-vingt-dix.")).toEqual(["mesures"]);
    expect(visitTopics("Il en voit cent par jour.")).toEqual([]);
    expect(visitTopics("")).toEqual([]);
  });
});

describe("spokenEffort", () => {
  it("prend le temps d'un devis, va vite pour le reste", () => {
    expect(spokenEffort("Ajoute deux heures au devis de Camille")).toBe("medium");
    expect(spokenEffort("Chiffre-moi un chauffe-eau")).toBe("medium");
    expect(spokenEffort("J'ai quoi demain ?")).toBe("low");
  });
});

describe("visitRequest", () => {
  it("demande ce qui est coché, puis donne le récit", () => {
    expect(visitRequest("Une douche.", ["message", "devis"])).toBe(
      "Je sors d'une visite : écris le devis complet et prépare un court message au client pour le remercier et lui dire quand il aura son devis.\n\nUne douche.",
    );
    expect(visitRequest("Une douche.", [])).toMatch(/dis-moi ce que tu en retiens/);
  });
  it("tient dans une question, même après un long récit", () => {
    expect(visitRequest("a".repeat(9000), VISIT_WANTS).length).toBeLessThan(5000);
  });
});
