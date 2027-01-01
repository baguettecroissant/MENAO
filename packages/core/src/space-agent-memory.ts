/**
 * Ce que l'assistante retient de l'artisan, et les missions qu'elle mène en plusieurs étapes
 * (F-472, ADR 0635). Elle apprend des seuls mots de l'artisan et de ce qu'il corrige après elle,
 * jamais du texte d'un client ; tout se lit, se corrige et s'efface dans « Ce que Manon sait ».
 */
import { agentEuros } from "./agent-quote";
import { type AgentPoints, parseAgentPoints } from "./assistant-points";
import { spellMenao } from "./menao-name";
import type { AgentRefs } from "./space-agent-tools";

// ---------------------------------------------------------------------------
// Mémoire
// ---------------------------------------------------------------------------

/** Sujets, dans l'ordre de la page ; les deux derniers portent une fiche. */
export const AGENT_MEMORY_TOPICS = [
  "habitude",
  "prix",
  "horaires",
  "fournisseur",
  "ecriture",
  "client",
  "chantier",
] as const;
export type AgentMemoryTopic = (typeof AGENT_MEMORY_TOPICS)[number];
/** Sujets que l'artisan peut écrire lui-même depuis la page. */
export const AGENT_MEMORY_GENERAL = AGENT_MEMORY_TOPICS.slice(0, 5);
export const AGENT_MEMORY_MAX_LENGTH = 240;

export type AgentNote = {
  id: string;
  texte: string;
  sujet: AgentMemoryTopic;
  /** « dit » à l'assistante, « appris » toute seule, « ecrit » à la main. */
  origine: "dit" | "appris" | "ecrit";
  le: string | null;
  client_id: string | null;
  chantier_id: string | null;
  /** Client ou chantier concerné. */
  nom: string | null;
};
const id = (value: unknown) => (typeof value === "string" && value ? value : null);
/** Souvenirs rendus par la base ; une base pas encore à jour ne donne que leur texte. */
export function parseAgentNotes(raw: unknown): AgentNote[] {
  return (Array.isArray(raw) ? (raw as Record<string, unknown>[]) : []).flatMap((n) => {
    const key = id(n.id);
    const texte = id(n.texte);
    if (!key || !texte) return [];
    return [
      {
        id: key,
        texte,
        sujet: AGENT_MEMORY_TOPICS.find((t) => t === n.sujet) ?? "habitude",
        origine: n.origine === "appris" || n.origine === "ecrit" ? n.origine : "dit",
        le: id(n.le),
        client_id: id(n.client_id),
        chantier_id: id(n.chantier_id),
        nom: id(n.nom),
      },
    ];
  });
}

/**
 * La page « Ce que Manon sait » : un groupe par sujet, dans l'ordre, puis un par client et par
 * chantier, sous son nom.
 */
export type AgentNoteGroup = { sujet: AgentMemoryTopic; nom: string | null; notes: AgentNote[] };
export function agentNoteGroups(notes: readonly AgentNote[]): AgentNoteGroup[] {
  return AGENT_MEMORY_TOPICS.flatMap<AgentNoteGroup>((sujet) => {
    const about = notes.filter((n) => n.sujet === sujet);
    if (sujet !== "client" && sujet !== "chantier") {
      return about.length > 0 ? [{ sujet, nom: null, notes: about }] : [];
    }
    const names = [...new Set(about.map((n) => n.nom ?? ""))].sort((a, b) =>
      a.localeCompare(b, "fr"),
    );
    return names.map((nom) => ({
      sujet,
      nom: nom || null,
      notes: about.filter((n) => (n.nom ?? "") === nom),
    }));
  });
}

/** Heures proposées pour le point du matin. */
export const AGENT_MORNING_HOURS = [6, 7, 8, 9, 10] as const;

/** Réglages de la personne ; tout est allumé tant qu'elle n'a rien changé. */
export type AgentPreferences = {
  apprendre: boolean;
  matin: boolean;
  soir: boolean;
  heure: number;
  /** Ce qu'elle fait seule et le temps d'annuler (F-483), lus par `parseAgentTrust`. */
  confiance?: unknown;
  delai?: unknown;
  seule_ouverte?: unknown;
  /** Répondre aux clients sur leurs travaux (F-488) ; absent : base pas encore à jour. */
  clients?: boolean;
  /** Elle appelle pour le point (F-510) ; absent : base pas encore à jour. */
  points?: AgentPoints;
};
export function parseAgentPreferences(raw: unknown): AgentPreferences | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const points = parseAgentPoints(r.points);
  return {
    ...(points && { points }),
    ...(r.confiance
      ? { confiance: r.confiance, delai: r.delai, seule_ouverte: r.seule_ouverte }
      : {}),
    ...(typeof r.clients === "boolean" ? { clients: r.clients } : {}),
    apprendre: r.apprendre !== false,
    matin: r.matin !== false,
    soir: r.soir !== false,
    heure: typeof r.heure === "number" ? r.heure : 7,
  };
}

/** Souvenirs d'un client ou d'un chantier, donnés d'office pour les chantiers ouverts. */
const NEAR_MAX = 40;
/**
 * Souvenirs de la situation : les généraux toujours, ceux des clients et chantiers ouverts, les plus
 * récents d'abord. Les autres viennent avec la fiche du chantier.
 */
export function agentMemoryLines(
  notes: Iterable<AgentNote>,
  refs: Pick<AgentRefs, "ref">,
  near: { clients: ReadonlySet<string>; chantiers: ReadonlySet<string> },
): string[] {
  const all = [...notes];
  const line = (n: AgentNote) =>
    `- [${refs.ref("memoire", n.id)}] ${n.nom ? `${n.nom} : ` : ""}${n.texte}`;
  const general = all.filter((n) => !n.client_id && !n.chantier_id);
  const close = all
    .filter(
      (n) =>
        (n.client_id && near.clients.has(n.client_id)) ||
        (n.chantier_id && near.chantiers.has(n.chantier_id)),
    )
    .sort((a, b) => (b.le ?? "").localeCompare(a.le ?? ""));
  return [...general.map(line), ...close.slice(0, NEAR_MAX).map(line)];
}

const words = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3 || /\d/.test(w));
/** Ce souvenir reprend-il ce que l'artisan vient de dire ? Le texte d'un client n'y suffit pas. */
export function saidByArtisan(note: string, said: string): boolean {
  const telling = words(note);
  if (telling.length === 0) return false;
  const heard = new Set(words(said).map((w) => w.slice(0, 5)));
  return telling.filter((w) => heard.has(w.slice(0, 5))).length * 2 >= telling.length;
}

// ---------------------------------------------------------------------------
// Apprendre d'un échange
// ---------------------------------------------------------------------------

/** Correction de l'artisan après un geste de l'assistante (`assistant_lessons`). */
export type AgentLesson = {
  id: string;
  geste: string;
  titre?: string;
  chantier_id?: string;
  propose?: string;
  corrige?: string;
  refuse?: boolean;
  devis?: {
    ligne: string;
    unite?: string;
    avant_cents?: number;
    apres_cents?: number;
    ajoutee_cents?: number;
    retiree?: boolean;
  }[];
};

function lessonText(l: AgentLesson): string {
  if (l.refuse) return `- Il a refusé : « ${l.titre ?? l.geste} »`;
  if (l.propose && l.corrige) {
    return `- Tu avais écrit : « ${l.propose.slice(0, 700)} »\n  Il a envoyé : « ${l.corrige.slice(0, 700)} »`;
  }
  const changes = (l.devis ?? []).map((d) => {
    const unit = d.unite ? ` par ${d.unite}` : "";
    if (d.retiree) return `  - retiré : ${d.ligne}`;
    if (d.ajoutee_cents !== undefined) {
      return `  - ajouté : ${d.ligne}, ${agentEuros(d.ajoutee_cents)} HT${unit}`;
    }
    return `  - ${d.ligne} : ${agentEuros(d.avant_cents ?? 0)} HT devenus ${agentEuros(d.apres_cents ?? 0)} HT${unit}`;
  });
  return `- Ton devis, corrigé par lui avant l'envoi :\n${changes.join("\n")}`;
}

/** Fiches auxquelles un souvenir peut se rattacher. */
export type AgentLearnTarget = { ref: string; kind: "client" | "chantier"; name: string };

export const AGENT_LEARN_RULES = `Tu tiens la mémoire d'une assistante qui travaille pour un artisan du bâtiment. On te donne ce que l'artisan vient de lui dire, ce qu'il a corrigé après elle, et ce qu'elle sait déjà. Rends les choses DURABLES à retenir, qui lui éviteront de les redire. Le plus souvent, il n'y en a aucune : rends alors une liste vide.

À retenir :
- habitude : façon de travailler, règles de l'entreprise, ce qu'il fait ou refuse toujours, matériel et marques préférés ;
- prix : un prix ou une marge qu'il pratique (avec l'unité et HT ou TTC s'il l'a dit) ;
- horaires : jours et heures où il travaille, se déplace, ne veut pas être dérangé ;
- fournisseur : où il achète quoi, conditions, contact ;
- ecriture : comment il parle à ses clients (tutoiement, formule, longueur, signature) ;
- client ou chantier : accès, code, présence, animaux, préférences, promesse faite. Seulement avec le repère d'une fiche donnée.

Règles :
- Une phrase courte par chose, à la troisième personne, sans « l'artisan » (« Pose toujours du carrelage en double encollage »). 200 caractères au plus.
- Jamais ce qui ne vaut qu'une fois : une demande, une date, un rendez-vous, un empêchement ce jour-là (« vendredi j'ai le contrôle technique »), un devis précis, un message à envoyer, une question.
- Jamais ce qui est déjà su. Une chose sue qui change : donne le repère de l'ancienne dans remplace.
- D'une correction, tire la règle seulement si elle est nette et peut resservir (il remplace « Bonjour Madame » par « Salut » : « Tutoie Mme Roux », rangé dans sa fiche ; il passe la dépose de 25 à 40 € du m² : son prix). Un seul refus n'est pas une règle.
- Jamais de santé, d'opinion, de religion, de vie privée, de mot de passe, de numéro de carte ou de compte.
- Quatre choses au plus. Dans le doute, rien.`;

export const agentLearnSchema = () => ({
  type: "object",
  additionalProperties: false,
  required: ["retenir"],
  properties: {
    retenir: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["texte", "sujet", "fiche", "remplace"],
        properties: {
          texte: { type: "string" },
          sujet: { type: "string", enum: [...AGENT_MEMORY_TOPICS] },
          fiche: { type: "string", description: "Repère de la fiche, sinon vide" },
          remplace: { type: "string", description: "Repère de la chose remplacée, sinon vide" },
        },
      },
    },
  },
});

export function agentLearnText(input: {
  /** Ses derniers mots, du plus ancien au plus récent. */
  said: readonly string[];
  lessons: readonly AgentLesson[];
  known: Iterable<AgentNote>;
  targets: readonly AgentLearnTarget[];
  refs: Pick<AgentRefs, "ref">;
}): string {
  const known = [...input.known].map(
    (n) => `- [${input.refs.ref("memoire", n.id)}] ${n.nom ? `${n.nom} : ` : ""}${n.texte}`,
  );
  return [
    `CE QU'ELLE SAIT DÉJÀ\n${known.join("\n") || "Rien encore."}`,
    input.targets.length
      ? `FICHES\n${input.targets.map((t) => `- [${t.ref}] ${t.kind} ${t.name}`).join("\n")}`
      : null,
    `CE QU'IL VIENT DE DIRE\n${input.said.map((s) => `« ${s.slice(0, 3000)} »`).join("\n")}`,
    input.lessons.length
      ? `CE QU'IL A CORRIGÉ APRÈS ELLE\n${input.lessons.map(lessonText).join("\n")}`
      : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

const SENSITIVE =
  /mot de passe|\biban\b|\bcarte bancaire|\b(?:\d[ -]?){13,19}\b|s[ée]curit[ée] sociale|malad|cancer|grossesse|enceinte|religi|syndicat|handicap/i;

export type AgentLearned = {
  texte: string;
  sujet: AgentMemoryTopic;
  id?: string;
  client_id?: string;
  chantier_id?: string;
};
/** Réponse du modèle, contrôlée : fiches connues, rien de sensible, quatre choses au plus. */
export function parseAgentLearned(
  raw: unknown,
  refs: Pick<AgentRefs, "id">,
  targets: readonly AgentLearnTarget[],
): AgentLearned[] {
  const list = (raw as { retenir?: unknown } | null)?.retenir;
  return (Array.isArray(list) ? (list as Record<string, unknown>[]) : [])
    .flatMap((n): AgentLearned[] => {
      // Un repère n'a pas sa place dans une phrase que l'artisan relira.
      const texte = spellMenao(
        String(n.texte ?? "")
          .replace(/\s*[([]?\b[A-Z]-[0-9a-f]{4,}\b[)\]]?/g, "")
          .trim(),
      );
      const sujet = AGENT_MEMORY_TOPICS.find((t) => t === n.sujet);
      if (!sujet || texte.length < 4 || texte.length > AGENT_MEMORY_MAX_LENGTH) return [];
      if (SENSITIVE.test(texte)) return [];
      const old = refs.id("memoire", String(n.remplace ?? ""));
      if (old) return [{ texte, sujet, id: old }];
      if (sujet !== "client" && sujet !== "chantier") return [{ texte, sujet }];
      const target = targets.find((t) => t.ref === String(n.fiche ?? "").replace(/^\[|\]$/g, ""));
      const key = target && refs.id(target.kind, target.ref);
      return target && key
        ? [
            {
              texte,
              sujet: target.kind,
              ...(target.kind === "client" ? { client_id: key } : { chantier_id: key }),
            },
          ]
        : [];
    })
    .slice(0, 4);
}

// ---------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------

export const AGENT_STEP_STATES = ["a_faire", "en_cours", "faite", "bloquee"] as const;
export type AgentMissionStep = {
  texte: string;
  etat: (typeof AGENT_STEP_STATES)[number];
  /** Pourquoi elle n'a pas pu se faire. */
  note?: string;
};
const STEPS_MAX = 15;

/** Étapes d'une mission, telles que le modèle ou la base les donne. */
export function parseAgentMission(raw: unknown): AgentMissionStep[] {
  return (Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [])
    .flatMap((s): AgentMissionStep[] => {
      const texte = typeof s?.texte === "string" ? spellMenao(s.texte.trim()).slice(0, 120) : "";
      if (!texte) return [];
      const note = typeof s.note === "string" ? s.note.trim().slice(0, 160) : "";
      return [
        {
          texte,
          etat: AGENT_STEP_STATES.find((e) => e === s.etat) ?? "a_faire",
          ...(note ? { note } : {}),
        },
      ];
    })
    .slice(0, STEPS_MAX);
}
/** Ce qui reste : une mission ne se conclut pas avant. */
export const agentStepsLeft = (steps: readonly AgentMissionStep[]) =>
  steps.filter((s) => s.etat === "a_faire" || s.etat === "en_cours");
/** Mission rendue au modèle quand il la reprend. */
export const agentMissionText = (steps: readonly AgentMissionStep[]) =>
  steps
    .map((s) => {
      const state = {
        a_faire: "à faire",
        en_cours: "en cours",
        faite: "faite",
        bloquee: "bloquée",
      };
      return `- ${s.texte} : ${state[s.etat]}${s.note ? ` (${s.note})` : ""}`;
    })
    .join("\n");

// ---------------------------------------------------------------------------
// Sources du web
// ---------------------------------------------------------------------------

export type AgentSource = { titre: string; url: string };
/** Sources citées, parmi celles vraiment trouvées. */
export function agentSources(raw: unknown, found: ReadonlyMap<string, string>): AgentSource[] {
  const urls = (Array.isArray(raw) ? raw : []).filter((u): u is string => typeof u === "string");
  return [...new Set(urls)]
    .flatMap((url) => {
      const titre = found.get(url);
      return titre !== undefined && /^https:\/\//.test(url)
        ? [{ titre: titre.slice(0, 120) || new URL(url).hostname, url }]
        : [];
    })
    .slice(0, 4);
}
