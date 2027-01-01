/**
 * L'assistante appelle pour le point du soir ou du matin (F-510, ADR 0669) : dans MENAO, jamais par
 * le réseau téléphonique. Ce que l'écran d'appel et la pile « C'est prêt » lisent et disent, les mêmes
 * sur le site et dans l'application. La base décide de la sonnerie, des faits et du départ.
 */
import type { AgentCard } from "./space-agent-chat";

export type AgentCallMoment = "matin" | "soir";
/** Ce qui sonne, ou la conversation en cours. */
export type AssistantCall = {
  id: string;
  moment: AgentCallMoment;
  statut: "sonne" | "repondu";
  /** Secondes de sonnerie qui restent. */
  reste: number;
  /** Sa première phrase. */
  ouverture: string;
};

export function parseAssistantCall(raw: unknown): AssistantCall | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r.id !== "string" || typeof r.ouverture !== "string") return null;
  if (r.statut !== "sonne" && r.statut !== "repondu") return null;
  return {
    id: r.id,
    moment: r.moment === "matin" ? "matin" : "soir",
    statut: r.statut,
    reste: typeof r.reste === "number" ? Math.max(0, r.reste) : 0,
    ouverture: r.ouverture,
  };
}

/**
 * Elle prend congé : sa dernière phrase dite, l'appel se termine. Une question l'en empêche, même
 * après « bonne soirée ».
 */
export function saysGoodbye(text: string): boolean {
  const last = text.trim().split("\n").at(-1) ?? "";
  return /\b(?:bonne (?:soirée|route|journée|nuit|fin de journée)|au revoir)\b[^?]{0,40}$/iu.test(
    last,
  );
}

// ---------------------------------------------------------------------------
// « C'est prêt », après l'appel
// ---------------------------------------------------------------------------

/** Devis à relire, geste à valider, ticket à photographier. */
export type ReadyThing = {
  genre: "devis" | "geste" | "ticket";
  card: AgentCard;
  /** Client du chantier concerné. */
  client: string | null;
  /** Depuis quand le départ est décidé (compte à rebours). */
  depuis: string | null;
  /** Dépense dont il manque le ticket. */
  depense: string | null;
};
export type ReadyPile = {
  appel: string;
  moment: AgentCallMoment;
  choses: ReadyThing[];
  /** Temps pour annuler, en minutes. */
  delai: number;
};

export function parseReady(raw: unknown): ReadyPile | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r.appel !== "string") return null;
  const said = (v: unknown) => (typeof v === "string" && v ? v : null);
  const choses = (Array.isArray(r.choses) ? (r.choses as Record<string, unknown>[]) : []).flatMap(
    (c): ReadyThing[] => {
      const genre = (["devis", "geste", "ticket"] as const).find((g) => g === c.genre);
      if (!genre || typeof c.id !== "string" || !c.view) return [];
      return [
        {
          genre,
          card: {
            id: c.id,
            kind: String(c.kind),
            args: (c.args ?? {}) as AgentCard["args"],
            view: c.view as AgentCard["view"],
            status: c.status as AgentCard["status"],
            reversible: c.reversible === true,
            done_at: said(c.done_at),
            part_le: said(c.part_le),
          },
          client: said(c.client),
          depuis: said(c.accorde_le),
          depense: said(c.depense),
        },
      ];
    },
  );
  return {
    appel: r.appel,
    moment: r.moment === "matin" ? "matin" : "soir",
    choses,
    delai: typeof r.delai === "number" ? r.delai : 10,
  };
}

/** Encore à valider, et déjà accordées (elles partent bientôt). */
export const readyWaiting = (pile: ReadyPile | null): ReadyThing[] =>
  (pile?.choses ?? []).filter((c) => c.card.status !== "programmee");
export const readyLeaving = (pile: ReadyPile | null): ReadyThing[] =>
  (pile?.choses ?? []).filter((c) => c.card.status === "programmee");

export type ReadyWords = {
  /** Après « 1 sur 3 · ». */
  de: string;
  titre: string;
  dit: string;
  /** Dans le bandeau vert, une fois accordée. */
  fini: string;
};

/** Ce que dit la carte d'une chose prête. */
export function readyWords({ genre, card, client }: ReadyThing): ReadyWords {
  const { view } = card;
  if (genre === "devis") {
    const total = view.tableau?.totaux.find((t) => t.fort) ?? view.tableau?.totaux.at(-1);
    const missing = view.tableau?.a_chiffrer ?? 0;
    return {
      de: view.titre,
      titre: [view.details[0]?.split(", ")[0] || view.titre, total?.valeur]
        .filter(Boolean)
        .join(", "),
      dit: missing
        ? `Écrit avec ce que vous m'avez raconté. ${missing === 1 ? "Une ligne attend son prix." : `${missing} lignes attendent leur prix.`}`
        : "Écrit avec vos prix et ce que vous m'avez raconté. Il reste à le relire.",
      fini: "Devis ouvert, prêt à relire",
    };
  }
  if (genre === "ticket") {
    return {
      de: "Achat du jour",
      titre: view.details[0] ?? view.titre,
      dit: client
        ? `Rangé sur le chantier de ${client}. Il ne manque que le ticket.`
        : "C'est noté dans vos dépenses. Il ne manque que le ticket.",
      fini: "Ticket rangé, achat complet",
    };
  }
  return {
    de: view.objet || !client ? view.titre : client,
    titre: view.objet ?? view.titre,
    dit: view.texte
      ? "Voici ce que je propose d'écrire. Changez ce que vous voulez."
      : view.details.join(", "),
    fini: view.fait,
  };
}
