/**
 * Habitudes confiées à l'assistante (F-510, ADR 0669) : « chaque vendredi, dis-moi qui me doit de
 * l'argent ». Elle les fait à l'heure dite, montre ce qu'elle a trouvé ou préparé, et rien ne part
 * sans un accord. La base décide de l'heure ; ici, leur rythme se lit, se dit et se contrôle.
 */
import { clockSaid } from "./assistant-points";
import { parisDateTime } from "./agenda";
import { spellMenao } from "./menao-name";
import { AgentRefusal, agentClock, agentDay, refuse } from "./space-agent-values";

export type HabitRhythm =
  /** 1 lundi… 7 dimanche. */
  | { genre: "semaine"; jours: number[] }
  /** 29, 30 ou 31 : le dernier jour quand le mois est plus court. */
  | { genre: "mois"; jour: number }
  /** Chaque jour travaillé sur un chantier. */
  | { genre: "chantier" }
  /** Tant de mois après un chantier fini ; `mot` : seulement si son titre le contient. */
  | { genre: "apres"; mois: number; mot?: string };

export type AgentHabit = {
  id: string;
  /** Habitude proposée par MENAO ; `null` : dite par l'artisan. */
  modele: string | null;
  titre: string;
  consigne: string;
  rythme: HabitRhythm;
  /** Minutes depuis minuit, heure de Paris. */
  heure: number;
  actif: boolean;
  prochaine: string | null;
  /** Ce qu'elle a trouvé la dernière fois, en quelques mots. */
  dernier: string | null;
  dernier_le: string | null;
};
export type HabitDraft = Pick<AgentHabit, "titre" | "consigne" | "rythme" | "heure">;

export const HABIT_TITLE_MAX = 60;
export const HABIT_TEXT_MAX = 600;
/** Vingt au plus par personne (contrôlé en base). */
export const HABITS_MAX = 20;
const FIRST_HOUR = 360;
const LAST_HOUR = 1200;

// ---------------------------------------------------------------------------
// Lire
// ---------------------------------------------------------------------------

export function parseHabitRhythm(raw: unknown): HabitRhythm | null {
  const r = raw as Record<string, unknown> | null;
  const whole = (v: unknown, min: number, max: number) =>
    typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;
  switch (r?.genre) {
    case "semaine": {
      const jours = (Array.isArray(r.jours) ? r.jours : []).flatMap((d) => whole(d, 1, 7) ?? []);
      return jours.length
        ? { genre: "semaine", jours: [...new Set(jours)].sort((a, b) => a - b) }
        : null;
    }
    case "mois": {
      const jour = whole(r.jour, 1, 31);
      return jour ? { genre: "mois", jour } : null;
    }
    case "chantier":
      return { genre: "chantier" };
    case "apres": {
      const mois = whole(r.mois, 1, 60);
      const mot = typeof r.mot === "string" ? r.mot.trim().slice(0, 40) : "";
      return mois ? { genre: "apres", mois, ...(mot ? { mot } : {}) } : null;
    }
    default:
      return null;
  }
}

/** La page « Ses habitudes » : ce qui est confié, et de quoi choisir ce qui se propose. */
export type HabitPage = {
  habitudes: AgentHabit[];
  /** L'entreprise a des salariés. */
  equipe: boolean;
  /** La personne est le patron, et non un chef d'équipe. */
  patron: boolean;
  /** Codes de ses métiers. */
  metiers: string[];
};
export function parseHabitPage(raw: unknown): HabitPage | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || !Array.isArray(r.habitudes)) return null;
  return {
    habitudes: parseHabits(r.habitudes),
    equipe: r.equipe === true,
    patron: r.patron === true,
    metiers: (Array.isArray(r.metiers) ? r.metiers : []).filter((m) => typeof m === "string"),
  };
}

export function parseHabits(raw: unknown): AgentHabit[] {
  return (Array.isArray(raw) ? (raw as Record<string, unknown>[]) : []).flatMap((h) => {
    const rythme = parseHabitRhythm(h.rythme);
    if (typeof h.id !== "string" || typeof h.titre !== "string" || !rythme) return [];
    const said = (v: unknown) => (typeof v === "string" && v ? v : null);
    return [
      {
        id: h.id,
        modele: said(h.modele),
        titre: h.titre,
        consigne: said(h.consigne) ?? "",
        rythme,
        heure: typeof h.heure === "number" ? h.heure : 480,
        actif: h.actif === true,
        prochaine: said(h.prochaine),
        dernier: said(h.dernier),
        dernier_le: said(h.dernier_le),
      },
    ];
  });
}

// ---------------------------------------------------------------------------
// Dire
// ---------------------------------------------------------------------------

const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"] as const;
const NUMBERS = ["", "un", "deux", "trois", "quatre", "cinq", "six"];

/** « Un an », « deux mois », « 18 mois ». */
function monthsSaid(mois: number): string {
  const [count, unit] = mois % 12 === 0 ? [mois / 12, "an"] : [mois, "mois"];
  return `${NUMBERS[count] ?? count} ${unit}${unit === "an" && count > 1 ? "s" : ""}`;
}
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Champs d'une habitude enregistrée, comme `save_assistant_habit` les attend. */
export const habitRow = (d: HabitDraft, modele: string | null = null) => ({
  p_titre: d.titre,
  p_consigne: d.consigne,
  p_rythme: d.rythme,
  p_heure: d.heure,
  ...(modele ? { p_modele: modele } : {}),
});

/** « Chaque vendredi à 17 h », « Le 5 du mois à 8 h », « Un an après chaque chauffe-eau posé ». */
export function habitRhythmSaid(rythme: HabitRhythm, heure: number): string {
  const at = ` à ${clockSaid(heure)}`;
  switch (rythme.genre) {
    case "semaine": {
      const days = rythme.jours.map((d) => DAYS[d - 1] ?? "");
      if (days.length === 7) return `Chaque jour${at}`;
      if (rythme.jours.join() === "1,2,3,4,5") return `Du lundi au vendredi${at}`;
      if (rythme.jours.join() === "1,2,3,4,5,6") return `Du lundi au samedi${at}`;
      const last = days.pop() ?? "";
      return `Chaque ${days.length ? `${days.join(", ")} et ${last}` : last}${at}`;
    }
    case "mois":
      return rythme.jour === 31
        ? `Le dernier jour du mois${at}`
        : `Le ${rythme.jour === 1 ? "1er" : rythme.jour} du mois${at}`;
    case "chantier":
      return `${heure >= 1020 ? "Chaque soir" : "Chaque jour"} de chantier${at}`;
    case "apres":
      return `${capital(monthsSaid(rythme.mois))} après chaque chantier${rythme.mot ? ` « ${rythme.mot} »` : " fini"}`;
  }
}

/** « Vendredi dernier : 2 factures en retard » ; `null` : pas encore faite. */
export function habitLastSaid(
  habit: Pick<AgentHabit, "dernier" | "dernier_le">,
  now: Date,
): string | null {
  if (!habit.dernier || !habit.dernier_le) return null;
  const today = parisDateTime(now).date;
  const day = parisDateTime(new Date(habit.dernier_le)).date;
  const ago = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
  const when =
    ago <= 0
      ? "Aujourd'hui"
      : ago === 1
        ? "Hier"
        : ago < 7
          ? `${capital(agentDay(day).split(" ")[0] ?? "")} dernier`
          : `Le ${agentDay(day, today).split(" ").slice(1).join(" ")}`;
  return `${when} : ${habit.dernier}`;
}

// ---------------------------------------------------------------------------
// Habitudes proposées
// ---------------------------------------------------------------------------

export type HabitModel = HabitDraft & {
  modele: string;
  /** Rythme tel qu'il se lit tant qu'elle n'est pas lancée. */
  quand: string;
  /** Utile seulement avec des salariés. */
  equipe?: true;
  /** Factures, devis et dépenses : le patron seul les voit. */
  argent?: true;
  /** Métiers concernés (codes de `trades`) ; absent : tous. */
  metiers?: readonly string[];
};

/** Entretien à proposer un an après, selon ce que l'entreprise pose. */
const UPKEEP: readonly { metiers: readonly string[]; mot: string; quand: string }[] = [
  { metiers: ["plombier"], mot: "chauffe-eau", quand: "Un an après chaque chauffe-eau posé" },
  { metiers: ["chauffagiste"], mot: "chaudière", quand: "Un an après chaque chaudière posée" },
  { metiers: ["climaticien"], mot: "clim", quand: "Un an après chaque climatisation posée" },
];

/** Dans l'ordre de la page. Rien ici que l'assistante ne fasse déjà toute seule. */
export const HABIT_MODELS: readonly HabitModel[] = [
  {
    modele: "impayes",
    titre: "Qui me doit de l'argent",
    argent: true,
    quand: "Chaque vendredi à 17 h",
    rythme: { genre: "semaine", jours: [5] },
    heure: 1020,
    consigne:
      "Dis-moi qui me doit de l'argent : les sommes et les factures en retard, qui, combien et depuis quand, puis le total. Prépare une relance pour chaque retard qui n'a pas été relancé cette semaine. S'il n'y a aucun retard, il n'y a rien à signaler.",
  },
  {
    modele: "heures",
    titre: "Les heures de l'équipe",
    quand: "Chaque soir de chantier à 18 h 30",
    rythme: { genre: "chantier" },
    heure: 1110,
    equipe: true,
    consigne:
      "Relève la journée de chaque personne de l'équipe : ses chantiers du jour, ses heures, ce qu'elle a coché ou signalé. Dis à part les consignes restées à faire.",
  },
  {
    modele: "comptable",
    titre: "Le dossier du comptable",
    argent: true,
    quand: "Le 5 du mois à 8 h",
    rythme: { genre: "mois", jour: 5 },
    heure: 480,
    consigne:
      "Prépare le dossier du comptable pour le mois dernier : total des factures et des dépenses, puis tout ce qui manque, dépense par dépense (ticket ou facture à prendre en photo, TVA à préciser).",
  },
  {
    modele: "commandes",
    titre: "Ce qu'il faut commander",
    quand: "Chaque lundi à 7 h, pour les chantiers de la semaine",
    rythme: { genre: "semaine", jours: [1] },
    heure: 420,
    consigne:
      "Pour les chantiers de cette semaine et de la suivante, fais la liste de ce qu'il faut commander, chantier par chantier, avec les quantités de la note technique ou du devis. Retire ce qui est déjà dans les dépenses du chantier. S'il n'y a aucun chantier, il n'y a rien à signaler.",
  },
  ...UPKEEP.map(({ metiers, mot, quand }) => ({
    modele: "entretien",
    titre: "Proposer l'entretien",
    quand,
    rythme: { genre: "apres" as const, mois: 12, mot },
    heure: 540,
    metiers,
    consigne:
      "Cela fait un an que ce chantier est fini : prépare un message au client pour lui proposer l'entretien, avec deux moments libres de mon agenda dans les deux prochaines semaines.",
  })),
  {
    modele: "nouvelles",
    titre: "Prendre des nouvelles du client",
    quand: "Deux mois après chaque chantier fini",
    rythme: { genre: "apres", mois: 2 },
    heure: 540,
    consigne:
      "Cela fait deux mois que ce chantier est fini : prépare un message court au client pour savoir si tout va bien, sans rien lui vendre.",
  },
  {
    modele: "dormants",
    titre: "Les devis qui dorment",
    argent: true,
    quand: "Le 1er du mois à 8 h, ceux à rappeler ou à classer",
    rythme: { genre: "mois", jour: 1 },
    heure: 480,
    consigne:
      "Regarde les devis envoyés depuis plus de trois semaines et restés sans réponse. Pour chacun, dis s'il vaut mieux rappeler le client ou laisser tomber, et pourquoi, puis prépare un mot pour ceux qui valent le coup. S'il n'y en a aucun, il n'y a rien à signaler.",
  },
];

/** Celles à proposer : pas encore lancées, utiles à cette entreprise, une seule par modèle. */
export function habitModelsFor({ habitudes, equipe, patron, metiers }: HabitPage): HabitModel[] {
  const seen = new Set(habitudes.map((h) => h.modele));
  return HABIT_MODELS.filter((m) => {
    if (seen.has(m.modele) || (m.equipe && !equipe) || (m.argent && !patron)) return false;
    if (m.metiers && !m.metiers.some((t) => metiers.includes(t))) return false;
    seen.add(m.modele);
    return true;
  });
}

/** Phrases à toucher sous « Dites-le comme à une collègue ». */
export const HABIT_EXAMPLES = [
  "Chaque jeudi soir, dis-moi si la météo gêne mes chantiers",
  "Le 20 du mois, compare ce que j'ai encaissé au mois d'avant",
  "Deux mois après un chantier, prends des nouvelles du client",
] as const;

// ---------------------------------------------------------------------------
// Comprendre une phrase
// ---------------------------------------------------------------------------

/** Champs que le modèle remplit, dans la discussion comme sur la page. */
export const habitFields = {
  titre: {
    type: "string",
    description: "Nom court de l'habitude, 40 caractères au plus (« La météo des chantiers »)",
  },
  consigne: {
    type: "string",
    description:
      "Ce qu'il faut faire chaque fois, dans ses mots, à l'impératif, sans le rythme (« Dis-moi si la météo gêne mes chantiers »)",
  },
  rythme: {
    type: "string",
    enum: ["semaine", "mois", "chantier", "apres"],
    description:
      "semaine : certains jours ; mois : un jour du mois ; chantier : chaque jour travaillé sur un chantier ; apres : tant de mois après un chantier fini",
  },
  jours: {
    type: "array",
    items: { type: "string", enum: [...DAYS] },
    description: "Rythme semaine : les jours (« tous les jours » : du lundi au vendredi)",
  },
  jour: {
    type: "integer",
    description: "Rythme mois : le jour, de 1 à 31 (31 : le dernier du mois)",
  },
  mois: { type: "integer", description: "Rythme apres : nombre de mois (un an : 12)" },
  mot: {
    type: "string",
    description:
      "Rythme apres : le mot qui doit être dans le titre du chantier (« chaudière »), s'il en a dit un",
  },
  heure: {
    type: "string",
    description:
      "Heure, HH:MM, entre 06:00 et 20:00. Non dite : « matin » 07:00, « soir » 17:30, sinon 08:00",
  },
} as const;

/** Habitude contrôlée ; une valeur impossible revient, dite simplement. */
export function habitFrom(input: Record<string, unknown>): HabitDraft {
  const said = (key: string) => (typeof input[key] === "string" ? input[key].trim() : "");
  const consigne = spellMenao(said("consigne"));
  if (consigne.length < 5 || consigne.length > HABIT_TEXT_MAX) {
    refuse(`consigne : ce qu'il faut faire chaque fois, ${HABIT_TEXT_MAX} caractères au plus`);
  }
  const titre = spellMenao(said("titre")).replace(/[.\s]+$/, "") || consigne;
  const rythme =
    parseHabitRhythm({
      genre: input.rythme,
      jours: (Array.isArray(input.jours) ? input.jours : []).map(
        (d) => DAYS.findIndex((day) => day === String(d).toLowerCase()) + 1,
      ),
      jour: input.jour,
      mois: input.mois,
      mot: input.mot,
    }) ?? refuse("rythme : quels jours, quel jour du mois, ou combien de mois après un chantier ?");
  const clock = said("heure") ? agentClock(said("heure")) : "08:00";
  const [h = 0, m = 0] = (clock ?? refuse("heure : HH:MM attendu")).split(":").map(Number);
  // Par demi-heure, comme la base les regarde.
  const heure = Math.round((h * 60 + m) / 30) * 30;
  if (heure < FIRST_HOUR || heure > LAST_HOUR) refuse("heure : entre 6 h et 20 h");
  return {
    titre: capital(titre.length > HABIT_TITLE_MAX ? `${titre.slice(0, 59).trimEnd()}…` : titre),
    consigne: capital(consigne),
    rythme,
    heure,
  };
}

export const HABIT_RULES = `Un artisan du bâtiment confie une habitude à son assistante, en une phrase. Comprends ce qu'il veut, quel jour et à quelle heure, et remplis les champs. Reprends ses mots, n'ajoute rien.

- clair : false si la phrase ne dit pas ce qu'il faut faire, ou ne dit pas quand et que rien ne permet de le choisir. Dans question, demande alors la seule chose qui manque, en une phrase courte, en le vouvoyant. Sinon question reste vide.
- Une heure non dite n'est pas un manque : « matin » 07:00, « soir » 17:30, sinon 08:00.
- « Toutes les semaines » sans jour : le vendredi. « Tous les mois » sans jour : le 1. « Tous les jours » : du lundi au vendredi.
- Une chose qui n'arrive qu'une fois (« rappelle-moi jeudi d'appeler Morand ») n'est pas une habitude : clair false, et question : « C'est pour une seule fois ? Demandez-le-moi dans la discussion, je vous le rappellerai. »
- Remplis tous les champs ; ceux qui ne servent pas au rythme choisi : jours vide, jour 0, mois 0, mot vide.`;

export const habitSchema = () => ({
  type: "object",
  additionalProperties: false,
  required: ["clair", "question", ...Object.keys(habitFields)],
  properties: {
    clair: { type: "boolean" },
    question: { type: "string" },
    ...habitFields,
  },
});

/** Ce qu'elle a compris, ou ce qu'elle demande ; `null` : réponse illisible. */
export function parseHabitUnderstood(raw: unknown): HabitDraft | { question: string } | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== "object") return null;
  if (r.clair !== true) {
    const question = typeof r.question === "string" ? spellMenao(r.question.trim()) : "";
    return question ? { question: question.slice(0, 200) } : null;
  }
  try {
    return habitFrom(r);
  } catch (error) {
    if (error instanceof AgentRefusal) return null;
    throw error;
  }
}

// ---------------------------------------------------------------------------
// La faire
// ---------------------------------------------------------------------------

export type HabitRun = HabitDraft & {
  /** Rythme « apres » : les chantiers finis il y a juste ce temps-là. */
  chantiers?: readonly { chantier_id: string; titre: string; fini_le: string }[] | null;
  dernier_le?: string | null;
};

/** Ce que l'assistante lit au moment de la faire, à la place d'une question de l'artisan. */
export function habitOrder(habit: HabitRun, refs: { ref(kind: "chantier", id: string): string }) {
  return [
    `HABITUDE « ${habit.titre} », ${habitRhythmSaid(habit.rythme, habit.heure).toLowerCase()}. L'artisan te l'a confiée : « ${habit.consigne} »`,
    habit.chantiers?.length
      ? `Chantiers concernés aujourd'hui :\n${habit.chantiers.map((c) => `- [${refs.ref("chantier", c.chantier_id)}] ${c.titre}, fini le ${agentDay(c.fini_le)}`).join("\n")}`
      : null,
    `Fais-la maintenant. Il n'est pas devant son écran : ne pose pas de question, lis ce qu'il faut et prépare les gestes utiles, il les validera. Tiens-toi à ce qu'il t'a demandé là, rien à côté. Ne répète pas ce qu'il sait déjà.`,
    `Ta réponse, avec l'outil repondre, commence par une ligne « BILAN : » suivie du résultat en 12 mots au plus, chiffres compris (« BILAN : 2 factures en retard, 1 240 €, 2 relances prêtes »), puis le détail utile. S'il n'y a vraiment rien à signaler, réponds seulement « RIEN ».`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Sa réponse : le bilan pour la liste et la notification, le texte pour la discussion. */
export function parseHabitAnswer(content: string): { bilan: string; texte: string } | null {
  const clean = content.trim();
  if (!clean || /^\**rien\**[\s.!]*$/i.test(clean)) return null;
  const [first = "", ...rest] = clean.split("\n");
  const said = /^[\s*]*bilan[\s*]*:[\s*]*(.+?)[\s*.]*$/iu.exec(first)?.[1]?.trim();
  const bilan = (said ?? (clean.split(/(?<=[.!?])\s/)[0] || clean)).replace(/\.$/, "");
  const detail = said ? rest.join("\n").trim() : clean;
  return {
    bilan: bilan.length > 150 ? `${bilan.slice(0, 149).trimEnd()}…` : bilan,
    texte: detail || `${capital(bilan)}.`,
  };
}
