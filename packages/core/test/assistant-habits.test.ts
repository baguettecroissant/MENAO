import { describe, expect, it } from "vitest";
import {
  HABIT_EXAMPLES,
  HABIT_MODELS,
  habitFrom,
  habitLastSaid,
  habitModelsFor,
  habitOrder,
  type HabitPage,
  habitRhythmSaid,
  habitRow,
  habitSchema,
  parseHabitAnswer,
  parseHabitPage,
  parseHabitRhythm,
  parseHabitUnderstood,
} from "../src/assistant-habits";
import { AGENT_EVENING_TIMES, clockSaid, parseAgentPoints } from "../src/assistant-points";

const page = (change: Partial<HabitPage> = {}): HabitPage => ({
  habitudes: [],
  equipe: false,
  patron: true,
  metiers: [],
  ...change,
});

describe("rythme d'une habitude (F-510)", () => {
  it("se lit, et refuse ce que la base refuserait", () => {
    expect(parseHabitRhythm({ genre: "semaine", jours: [5, 1, 5] })).toEqual({
      genre: "semaine",
      jours: [1, 5],
    });
    expect(parseHabitRhythm({ genre: "semaine", jours: [] })).toBeNull();
    expect(parseHabitRhythm({ genre: "semaine", jours: [9] })).toBeNull();
    expect(parseHabitRhythm({ genre: "mois", jour: 32 })).toBeNull();
    expect(parseHabitRhythm({ genre: "apres", mois: 12, mot: " chaudière " })).toEqual({
      genre: "apres",
      mois: 12,
      mot: "chaudière",
    });
    expect(parseHabitRhythm({ genre: "lune" })).toBeNull();
    expect(parseHabitRhythm(null)).toBeNull();
  });

  it("se dit comme on parle", () => {
    const said = (r: Parameters<typeof habitRhythmSaid>[0], h: number) => habitRhythmSaid(r, h);
    expect(said({ genre: "semaine", jours: [5] }, 1020)).toBe("Chaque vendredi à 17 h");
    expect(said({ genre: "semaine", jours: [1, 3, 5] }, 450)).toBe(
      "Chaque lundi, mercredi et vendredi à 7 h 30",
    );
    expect(said({ genre: "semaine", jours: [1, 2, 3, 4, 5] }, 480)).toBe(
      "Du lundi au vendredi à 8 h",
    );
    expect(said({ genre: "semaine", jours: [1, 2, 3, 4, 5, 6, 7] }, 480)).toBe("Chaque jour à 8 h");
    expect(said({ genre: "mois", jour: 1 }, 480)).toBe("Le 1er du mois à 8 h");
    expect(said({ genre: "mois", jour: 31 }, 480)).toBe("Le dernier jour du mois à 8 h");
    expect(said({ genre: "chantier" }, 1110)).toBe("Chaque soir de chantier à 18 h 30");
    expect(said({ genre: "chantier" }, 720)).toBe("Chaque jour de chantier à 12 h");
    expect(said({ genre: "apres", mois: 12 }, 540)).toBe("Un an après chaque chantier fini");
    expect(said({ genre: "apres", mois: 24, mot: "clim" }, 540)).toBe(
      "Deux ans après chaque chantier « clim »",
    );
    expect(said({ genre: "apres", mois: 18 }, 540)).toBe("18 mois après chaque chantier fini");
  });

  it("dit la dernière fois simplement", () => {
    const now = new Date("2027-03-08T09:00:00Z");
    const last = (dernier_le: string | null) =>
      habitLastSaid({ dernier: "2 factures en retard", dernier_le }, now);
    expect(last("2027-03-08T07:00:00Z")).toBe("Aujourd'hui : 2 factures en retard");
    expect(last("2027-03-07T16:00:00Z")).toBe("Hier : 2 factures en retard");
    expect(last("2027-03-05T16:00:00Z")).toBe("Vendredi dernier : 2 factures en retard");
    expect(last("2027-02-05T16:00:00Z")).toBe("Le 5 février : 2 factures en retard");
    expect(last(null)).toBeNull();
  });
});

describe("habitudes proposées", () => {
  it("tient dans ce que la base accepte", () => {
    for (const m of HABIT_MODELS) {
      expect(parseHabitRhythm(m.rythme)).toEqual(m.rythme);
      expect(m.heure % 30).toBe(0);
      expect(m.titre.length).toBeLessThanOrEqual(60);
      expect(m.consigne.length).toBeLessThanOrEqual(600);
    }
  });

  it("propose selon la personne, l'équipe et le métier, jamais deux fois", () => {
    const names = (p: HabitPage) => habitModelsFor(p).map((m) => m.modele);
    expect(names(page())).toEqual(["impayes", "comptable", "commandes", "nouvelles", "dormants"]);
    expect(names(page({ equipe: true, metiers: ["chauffagiste", "plombier"] }))).toEqual([
      "impayes",
      "heures",
      "comptable",
      "commandes",
      "entretien",
      "nouvelles",
      "dormants",
    ]);
    // Un chef ne voit pas l'argent de l'entreprise.
    expect(names(page({ patron: false, equipe: true }))).toEqual([
      "heures",
      "commandes",
      "nouvelles",
    ]);
    const done = habitModelsFor(
      page({ habitudes: [{ modele: "impayes" }] as HabitPage["habitudes"] }),
    );
    expect(done.map((m) => m.modele)).not.toContain("impayes");
  });

  it("relit la page, et se tait sur une base pas encore à jour", () => {
    expect(parseHabitPage(null)).toBeNull();
    expect(parseHabitPage([])).toBeNull();
    const read = parseHabitPage({
      habitudes: [
        {
          id: "h1",
          modele: null,
          titre: "La météo",
          consigne: "Dis-moi la météo",
          rythme: { genre: "semaine", jours: [4] },
          heure: 1050,
          actif: true,
        },
        { id: "h2", titre: "Illisible", rythme: {} },
      ],
      equipe: true,
      patron: true,
      metiers: ["plombier", 3],
    });
    expect(read?.habitudes.map((h) => h.id)).toEqual(["h1"]);
    expect(read).toMatchObject({ equipe: true, patron: true, metiers: ["plombier"] });
  });
});

describe("comprendre une habitude dite", () => {
  const said = {
    titre: "la météo des chantiers.",
    consigne: "dis-moi si la météo gêne mes chantiers",
    rythme: "semaine",
    jours: ["jeudi"],
    heure: "17:30",
  };
  it("range la phrase, la majuscule et le point compris", () => {
    expect(habitFrom(said)).toEqual({
      titre: "La météo des chantiers",
      consigne: "Dis-moi si la météo gêne mes chantiers",
      rythme: { genre: "semaine", jours: [4] },
      heure: 1050,
    });
    expect(habitRow(habitFrom(said), "x")).toMatchObject({ p_heure: 1050, p_modele: "x" });
  });
  it("heure arrondie à la demi-heure, 8 h sans rien de dit, jamais la nuit", () => {
    expect(habitFrom({ ...said, heure: "17:40" }).heure).toBe(1050);
    expect(habitFrom({ ...said, heure: undefined }).heure).toBe(480);
    expect(() => habitFrom({ ...said, heure: "23:00" })).toThrow("6 h et 20 h");
    expect(() => habitFrom({ ...said, jours: [] })).toThrow("rythme");
    expect(() => habitFrom({ ...said, consigne: "" })).toThrow("consigne");
  });
  it("demande ce qui manque plutôt que de deviner", () => {
    expect(parseHabitUnderstood({ clair: false, question: " Quel jour ? " })).toEqual({
      question: "Quel jour ?",
    });
    expect(parseHabitUnderstood({ clair: false, question: "" })).toBeNull();
    expect(parseHabitUnderstood({ ...said, clair: true })).toMatchObject({ heure: 1050 });
    expect(parseHabitUnderstood({ ...said, clair: true, heure: "23:00" })).toBeNull();
    expect(parseHabitUnderstood("non")).toBeNull();
  });
  it("demande au modèle les mêmes champs que dans la discussion", () => {
    expect(habitSchema().required).toContain("rythme");
    expect(HABIT_EXAMPLES).toHaveLength(3);
  });
});

describe("faire une habitude", () => {
  it("rappelle la consigne et les chantiers du jour", () => {
    const order = habitOrder(
      {
        titre: "Proposer l'entretien",
        consigne: "Prépare un message.",
        rythme: { genre: "apres", mois: 12, mot: "chaudière" },
        heure: 540,
        chantiers: [{ chantier_id: "c1", titre: "Pose chaudière", fini_le: "2026-03-08" }],
      },
      { ref: () => "C-0001" },
    );
    expect(order).toContain("[C-0001] Pose chaudière, fini le dimanche 8 mars");
    expect(order).toContain("RIEN");
  });
  it("sépare le bilan du détail, et se tait quand il n'y a rien", () => {
    expect(parseHabitAnswer("BILAN : 2 factures en retard, 1 240 €.\n\nMorand : 800 €")).toEqual({
      bilan: "2 factures en retard, 1 240 €",
      texte: "Morand : 800 €",
    });
    expect(parseHabitAnswer("**BILAN :** Rien de prévu dehors")).toEqual({
      bilan: "Rien de prévu dehors",
      texte: "Rien de prévu dehors.",
    });
    expect(parseHabitAnswer("RIEN.")).toBeNull();
    expect(parseHabitAnswer(" ")).toBeNull();
    expect(parseHabitAnswer("Deux clients attendent. Le premier est Morand.")).toEqual({
      bilan: "Deux clients attendent",
      texte: "Deux clients attendent. Le premier est Morand.",
    });
    expect(parseHabitAnswer(`BILAN : ${"a".repeat(200)}`)?.bilan).toHaveLength(150);
  });
});

describe("le point, écrit ou de vive voix", () => {
  it("les appels restent éteints sans la voix dans la formule", () => {
    expect(parseAgentPoints(undefined)).toBeUndefined();
    expect(parseAgentPoints({ appels: false, soir_appel: true, soir_a: 1050 })).toEqual({
      matin_appel: false,
      soir_appel: false,
      soir_a: 1050,
      appels: false,
    });
    expect(parseAgentPoints({ appels: true, matin_appel: true, soir_a: 999 })).toEqual({
      matin_appel: true,
      soir_appel: false,
      soir_a: 1110,
      appels: true,
    });
  });
  it("dit ses heures", () => {
    expect(AGENT_EVENING_TIMES.map(clockSaid)).toEqual([
      "17 h",
      "17 h 30",
      "18 h",
      "18 h 30",
      "19 h",
    ]);
  });
});
