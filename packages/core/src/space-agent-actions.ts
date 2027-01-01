/**
 * Gestes de l'assistante personnelle (F-422, ADR 0590) : chaque appel du modèle devient un geste
 * précis (genre et valeurs attendus par `assistant_run_action` en base) et la carte que l'artisan
 * lit. Ce qui part chez un client, ou ne se défait pas, attend sa confirmation ; le reste se fait
 * aussitôt et s'annule.
 */
import { addDays, parisDateTime, timeToMinutes } from "./agenda";
import type { AgentHeard } from "./agent-heard";
import { agentEuros, type AgentTable } from "./agent-quote";
import { parisLocalToDate } from "./appointment";
import { AGENT_FILE_ROWS_MAX, type AgentFileKind } from "./agent-files";
import { EXPENSE_CATEGORIES, type ExpenseCategory, type ExpenseReading } from "./expense-reading";
import { type AgentMoneyBook, emptyAgentMoneyBook, prepareAgentMoney } from "./space-agent-money";
import { type AgentNote, AGENT_MEMORY_TOPICS } from "./space-agent-memory";
import type { AgentCall, AgentLink, AgentRefKind, AgentRefs } from "./space-agent-tools";
import {
  agentClock,
  agentDate,
  agentDay,
  agentInstant,
  AgentRefusal,
  agentTime,
  duration,
  EMAIL,
  minutesSaid,
  needDate,
  needText,
  needTime,
  PHONE,
  refuse,
  text,
} from "./space-agent-values";
import { type AgentHabit, habitFrom, habitRhythmSaid } from "./assistant-habits";
import { LETTER_MAX } from "./letters";
import { INSTRUCTION_MAX, INSTRUCTION_NOTE_MAX } from "./team-day";
import { type AgentWorkBook, emptyAgentWorkBook, prepareAgentWork } from "./space-agent-work";

export { agentClock, agentDate, agentDay, agentInstant, agentTime } from "./space-agent-values";

// ---------------------------------------------------------------------------
// Ce que l'assistante connaît
// ---------------------------------------------------------------------------

export type AgentChantier = {
  id: string;
  title: string;
  client: string | null;
  /** « client » : client de l'entreprise, sans compte MENAO. */
  origin: "menao" | "client";
  status: string;
  phone: string | null;
  /** Client du carnet de l'entreprise, et son e-mail. */
  clientId?: string | null;
  email?: string | null;
  place: string | null;
  /** Numéro et rue. */
  address?: string | null;
  /** Personnes de l'équipe sur ce chantier, connues une fois sa fiche lue. */
  team?: string[];
  visit: { id: string | null; startsAt: string; minutes: number } | null;
};
export type AgentRequest = { id: string; title: string; client: string | null; status: string };
export type AgentQuote = {
  id: string;
  chantierId: string;
  status: string;
  updatedAt: string;
  /** Dernier jour pour le signer, AAAA-MM-JJ. */
  validUntil?: string | null;
};
export type AgentBlocked = {
  id: string;
  label: string | null;
  startsAt: string;
  endsAt: string;
  weekly: boolean;
  /** Rendez-vous pris par la secrétaire : l'appelant attend l'artisan. */
  caller: string | null;
};

export type AgentPiece = {
  id: string;
  kind: AgentFileKind;
  name: string;
  /** Joint à la demande en cours : le donner, c'est demander de s'en servir. */
  fresh: boolean;
  /** Ticket ou facture, une fois lu ; `null` : illisible. */
  reading?: ExpenseReading | null;
};

/** Courrier à en-tête déjà écrit (F-489). */
export type AgentLetter = {
  recipient: string;
  address: string[];
  subject: string;
  body: string;
  /** AAAA-MM-JJ. */
  dated: string;
  chantierId: string | null;
  clientId: string | null;
};

/** Choses citées par un repère pendant une question. */
export type AgentBook = AgentMoneyBook &
  AgentWorkBook & {
    chantiers: Map<string, AgentChantier>;
    demandes: Map<string, AgentRequest>;
    devis: Map<string, AgentQuote>;
    clients: Map<string, { id: string; name: string }>;
    avis: Map<string, { author: string; replied: boolean }>;
    appels: Map<string, { caller: string; done: boolean }>;
    creneaux: Map<string, AgentBlocked>;
    absences: Map<string, { label: string | null; startsOn: string; endsOn: string }>;
    rappels: Map<string, { text: string; at: string }>;
    /** Habitudes confiées (F-510). */
    habitudes: Map<string, AgentHabit>;
    memoire: Map<string, AgentNote>;
    /** Équipe de l'entreprise, hors patron. */
    equipe: Map<string, string>;
    /** Chefs d'équipe : ils voient tous les chantiers. */
    chefs: Set<string>;
    consignes: Map<string, { text: string; name: string; done: boolean }>;
    courriers: Map<string, AgentLetter>;
    /** Paiements en attente : chantier et tranche. */
    /** Photos, images de vidéo et documents joints à la discussion (F-466). */
    fichiers: Map<string, AgentPiece>;
    impayes: { chantierId: string; tranche: string; cents: number; avenantId?: string | null }[];
  };

export const emptyAgentBook = (): AgentBook => ({
  chantiers: new Map(),
  demandes: new Map(),
  devis: new Map(),
  clients: new Map(),
  avis: new Map(),
  appels: new Map(),
  creneaux: new Map(),
  absences: new Map(),
  rappels: new Map(),
  habitudes: new Map(),
  memoire: new Map(),
  equipe: new Map(),
  chefs: new Set(),
  consignes: new Map(),
  courriers: new Map(),
  fichiers: new Map(),
  impayes: [],
  ...emptyAgentMoneyBook(),
  ...emptyAgentWorkBook(),
});

// ---------------------------------------------------------------------------
// Gestes
// ---------------------------------------------------------------------------

/** Genres de geste, les mêmes que dans `app.assistant_run()`. */
export const AGENT_ACTION_KINDS = [
  "message",
  "sms",
  "creneaux",
  "creneaux_demande",
  "rdv_demande",
  "refuser_demande",
  "deplacer_rdv",
  "visite",
  "annuler_visite",
  "en_route",
  "relancer_devis",
  "relancer_paiement",
  "demarrage",
  "prevenir_jours",
  "travaux_termines",
  "repondre_avis",
  "nouveau_chantier",
  "bloquer",
  "liberer",
  "absence",
  "retirer_absence",
  "jours_travaux",
  "pause",
  "client",
  "note_chantier",
  "note_visite",
  "note_carnet",
  "dictee_devis",
  "rappel",
  "retirer_rappel",
  "habitude",
  "habitude_pause",
  "retirer_habitude",
  "retenir",
  "oublier",
  "appel_traite",
  "secretaire_pause",
  "secretaire_consigne",
  "depense",
  "photos_chantier",
  "equipe",
  "consigne",
  "consigne_faite",
  "courrier",
  "devis",
  "envoyer_devis",
  "refaire_devis",
  "relance_devis",
  "facture",
  "reglement",
  "reglement_facture",
  "avoir",
  "situation",
  "avenant",
  "envoyer_avenant",
  "reglages_devis",
  "ouvrage",
  "modifier_client",
  "annuler_chantier",
  "horaires",
  "reception",
  "reserves_levees",
  "decaler_travaux",
  "journal_client",
  "demande_photos",
  "virement",
  "depense_payee",
  "corriger_depense",
  "supprimer_depense",
  "appel_rdv",
  "appel_chantier",
  "prix_appel_offres",
  "vitrine",
  "avant_apres",
] as const;
export type AgentActionKind = (typeof AGENT_ACTION_KINDS)[number];

/** Carte montrée à l'artisan. */
export type AgentActionView = {
  /** Avant le geste : « Message à Camille Martin ». */
  titre: string;
  /** Une fois fait : « Message envoyé à Camille Martin ». */
  fait: string;
  details: string[];
  /** Bouton de confirmation. */
  bouton: string;
  /** Message : pourquoi elle l'a écrit, dit à l'artisan (« Il demande quand vous revenez »). */
  objet?: string;
  /** Texte à relire et à corriger avant l'envoi. */
  texte?: string;
  max?: number;
  /** SMS prêt : destinataire. */
  telephone?: string;
  /** Chantier concerné, à ouvrir. */
  chantier?: string;
  /** Devis, facture ou avenant, ligne par ligne. */
  tableau?: AgentTable;
  /** Case à cocher par l'artisan avant de confirmer (envoi d'un devis ou d'un avenant, ADR 0552). */
  accord?: string;
  /** Écran à ouvrir depuis la carte ; `chantier` sinon. */
  lien?: AgentLink;
  /** Une fois fait : numéro du devis ou de la facture. */
  numero?: string;
  /** Une fois fait : courrier à ouvrir. */
  courrier?: string;
};

export type AgentAction = {
  kind: AgentActionKind;
  args: Record<string, unknown>;
  view: AgentActionView;
  /** Fait aussitôt ; sinon l'artisan confirme. */
  direct: boolean;
  /** Ce que le modèle en retient, en plus de la carte : devis relu, prix à demander. */
  modele?: string;
  /** Pièces à copier avec le geste : le ticket d'une dépense, les photos d'un chantier (F-466). */
  fichiers?: { ids: string[]; dossier: "depense" | "suivi" | "visite" };
  /** L'artisan vient de joindre la pièce : elle vaut demande. */
  demande?: true;
  /** Facture : repère de celle qui attend et que celle-ci remplace, ou « non ». */
  corrige?: string;
};

/** Refus de la base, dit à l'artisan : nos phrases en français, jamais un message technique. */
export function agentRefusal(error: { code?: string; message?: string }): string | null {
  const { code = "", message = "" } = error;
  const ours =
    /^(P0|22|28|42501|53|55)/.test(code) &&
    !/violates|permission denied|null value|invalid input/i.test(message);
  return ours && message ? message : null;
}

/** Étapes où le suivi du chantier est ouvert, comme `app.chantier_journal_open`. */
const JOURNAL: ReadonlySet<string> = new Set([
  "planifie",
  "en_cours",
  "travaux_termines",
  "reserves_a_lever",
]);

/** Ce que vise un geste, pour savoir qu'un nouveau remplace celui qui attendait. */
const TARGETS = [
  "demande_id",
  "chantier_id",
  "rendez_vous_id",
  "devis_id",
  "avis_id",
  "facture_id",
  "client_id",
  "appel_id",
  "courrier_id",
  "id",
];

/** Même genre et même objet : le message corrigé remplace le premier, pas celui d'un autre client. */
export function sameAgentTarget(
  a: { kind: string; args: Record<string, unknown>; view: Pick<AgentActionView, "titre"> },
  b: { kind: string; args: Record<string, unknown>; view: Pick<AgentActionView, "titre"> },
): boolean {
  // Deux factures d'un même client sont deux factures : `agentInvoiceTwin` fait trancher.
  // Deux lots de photos aussi, et deux tickets.
  if (
    a.kind !== b.kind ||
    ["facture", "photos_chantier", "depense", "consigne", "courrier"].includes(a.kind)
  ) {
    return false;
  }
  // Acompte et solde du même chantier : deux règlements.
  if (a.args.tranche !== b.args.tranche) return false;
  const key = TARGETS.find((k) => a.args[k] || b.args[k]);
  return key ? a.args[key] === b.args[key] : a.view.titre === b.view.titre;
}

type Card = {
  kind: string;
  args: Record<string, unknown>;
  view: Pick<AgentActionView, "titre">;
};
/**
 * Facture qui attend déjà, pour le même client ou les mêmes travaux : corrigée par la nouvelle, ou
 * bien une autre ? L'assistante doit le dire ; deux factures pour un seul travail ne se devinent pas.
 */
export function agentInvoiceTwin<T extends Card>(action: Card, waiting: readonly T[]): T | null {
  if (action.kind !== "facture") return null;
  const same = (a: unknown, b: unknown) => typeof a === "string" && a !== "" && a === b;
  return (
    waiting.find(
      (w) =>
        w.kind === "facture" &&
        (same(w.args.client_id, action.args.client_id) ||
          same(w.view.titre, action.view.titre) ||
          same(w.args.titre, action.args.titre)),
    ) ?? null
  );
}

/** Client de l'entreprise, sans compte : MENAO ne lui écrit pas. */
const UNTOLD = "Cette personne n'est pas prévenue : appelez-la";
const BY_TEXT = "ce client n'a pas de compte MENAO : préviens-le par SMS avec envoyer_message";
const untold = (c: Pick<AgentChantier, "origin">) => (c.origin === "client" ? [UNTOLD] : []);

export type AgentPrepared = { ok: true; actions: AgentAction[] } | { ok: false; error: string };

const TRANCHE: Record<string, string> = {
  acompte: "l'acompte",
  demarrage: "le paiement au démarrage",
  solde: "le solde",
};
const REFUSAL: Record<string, string> = {
  planning_complet: "Planning complet",
  hors_expertise: "Hors de mes compétences",
  hors_zone: "Hors de ma zone",
  trop_petit: "Chantier trop petit",
  trop_gros: "Chantier trop important",
  autre: "Autre raison",
};
const CANCEL: Record<string, string> = {
  empechement: "Empêchement",
  meteo: "Météo",
  client: "À la demande du client",
  autre: "Autre raison",
};

/** Mêmes noms que dans la page Dépenses. */
const EXPENSE_SAID: Record<ExpenseCategory, string> = {
  materiaux: "Matériaux",
  outillage: "Outillage",
  location: "Location",
  sous_traitance: "Sous-traitance",
  carburant: "Carburant et déplacements",
  abonnements: "Logiciel et abonnements",
  autre: "Autre",
};

// ---------------------------------------------------------------------------
// Préparation
// ---------------------------------------------------------------------------

export type AgentPrepareContext = {
  book: AgentBook;
  refs: Pick<AgentRefs, "id">;
  now: Date;
  /** Ce que l'artisan a dit, et ce que ses documents portent : rien d'autre ne devient un prix. */
  heard: AgentHeard;
  /** Identifiant neuf (UUID). */
  newId(): string;
};

/** Prépare le ou les gestes d'un appel ; l'erreur revient au modèle, dite simplement. */
export function prepareAgentActions(
  { tool, input }: AgentCall,
  { book, refs, now, heard, newId }: AgentPrepareContext,
): AgentPrepared {
  const today = parisDateTime(now).date;

  function find<T>(
    kind: AgentRefKind,
    key: string,
    from: ReadonlyMap<string, T>,
  ): { id: string; it: T } {
    const ref = input[key];
    const id = typeof ref === "string" ? refs.id(kind, ref) : null;
    const it = id === null ? undefined : from.get(id);
    return id !== null && it !== undefined
      ? { id, it }
      : refuse(`${key} : repère inconnu. Reprends celui de la situation, ou cherche d'abord.`);
  }
  const site = (key = "chantier") => find("chantier", key, book.chantiers).it;
  const who = (c: { client: string | null; title: string }) =>
    c.client || `client de « ${c.title} »`;
  const about = (c: AgentChantier) => (c.client ? [c.title] : []);
  const single = (action: AgentAction): AgentPrepared => ({ ok: true, actions: [action] });
  const upcoming = (date: string, time: string) =>
    parisLocalToDate(date, time).getTime() > now.getTime()
      ? parisLocalToDate(date, time)
      : refuse(`${agentDay(date)} à ${agentTime(time)} est déjà passé`);

  function slots(min: number, max: number): string[] {
    const raw = Array.isArray(input.creneaux) ? input.creneaux : [];
    const read = raw.map((value) => {
      const [day, clock] = String(value).trim().split(/[T ]+/, 2);
      const date = agentDate(day) ?? refuse("creneaux : AAAA-MM-JJ HH:MM attendu");
      const time = agentClock(clock) ?? refuse("creneaux : AAAA-MM-JJ HH:MM attendu");
      return upcoming(date, time).toISOString();
    });
    const unique = [...new Set(read)].sort();
    return unique.length >= min && unique.length <= max
      ? unique
      : refuse(min === max ? `${min} créneaux attendus` : `de ${min} à ${max} créneaux différents`);
  }

  function person(): { fields: Record<string, string>; name: string; contact: string[] } | null {
    const first = text(input, "prenom", 80);
    const last = text(input, "nom", 80);
    const company = text(input, "societe", 160);
    if (!first && !last && !company) return null;
    const phone = text(input, "telephone", 20);
    const email = text(input, "email", 200);
    if (phone && !PHONE.test(phone)) refuse("telephone : numéro invalide");
    if (email && !EMAIL.test(email)) refuse("email : adresse invalide");
    const place = [text(input, "code_postal", 10), text(input, "ville", 120)]
      .filter(Boolean)
      .join(" ");
    const fields: [string, string | null][] = [
      ["kind", company ? "pro" : "particulier"],
      ["first_name", first],
      ["last_name", last],
      ["company_name", company],
      ["phone", phone],
      ["email", email],
      ["adresse", text(input, "adresse", 200)],
      ["code_postal", text(input, "code_postal", 10)],
      ["ville_nom", text(input, "ville", 120)],
    ];
    return {
      fields: Object.fromEntries(fields.filter((f): f is [string, string] => Boolean(f[1]))),
      name: company ?? [first, last].filter(Boolean).join(" "),
      contact: [
        [phone, email].filter(Boolean).join(" · "),
        [text(input, "adresse", 200), place].filter(Boolean).join(", "),
      ].filter(Boolean),
    };
  }

  function prepare(): AgentPrepared {
    switch (tool) {
      case "envoyer_message": {
        const c = site();
        const body = needText(input, "texte", 2000);
        if (/\[[^\]]{2,}\]/.test(body)) refuse("texte : aucun passage entre crochets à compléter");
        const why = text(input, "raison", 80)?.replace(/\.$/, "");
        const objet = why ? { objet: why } : {};
        if (c.origin === "client") {
          if (!c.phone) refuse(`pas de téléphone pour ${who(c)} : demande-le à l'artisan`);
          return single({
            kind: "sms",
            args: { chantier_id: c.id, texte: body },
            view: {
              titre: `SMS pour ${who(c)}`,
              fait: `SMS préparé pour ${who(c)}`,
              details: about(c),
              bouton: "Ouvrir le SMS",
              ...objet,
              texte: body,
              max: 2000,
              telephone: c.phone ?? "",
              chantier: c.id,
            },
            direct: false,
          });
        }
        return single({
          kind: "message",
          args: { chantier_id: c.id, texte: body },
          view: {
            titre: `Message à ${who(c)}`,
            fait: `Message envoyé à ${who(c)}`,
            details: about(c),
            bouton: "Envoyer",
            ...objet,
            texte: body,
            max: 2000,
            chantier: c.id,
          },
          direct: false,
        });
      }

      case "proposer_creneaux": {
        if (typeof input.demande === "string" && input.demande) {
          const { it } = find("demande", "demande", book.demandes);
          const chosen = slots(2, 3);
          return single({
            kind: "creneaux_demande",
            args: { demande_id: it.id, creneaux: chosen },
            view: {
              titre: `Créneaux proposés à ${who(it)}`,
              fait: `Créneaux envoyés à ${who(it)}`,
              details: chosen.map((s) => agentInstant(s, today)),
              bouton: "Proposer ces créneaux",
            },
            direct: false,
          });
        }
        const c = site();
        if (c.origin === "client") {
          refuse(
            "ce client n'a pas de compte MENAO : écris-lui les créneaux avec envoyer_message, ou fixe la visite convenue avec fixer_rendez_vous",
          );
        }
        const chosen = slots(1, 3);
        const body = text(input, "texte", 500);
        return single({
          kind: "creneaux",
          args: { chantier_id: c.id, creneaux: chosen, ...(body ? { texte: body } : {}) },
          view: {
            titre: `Créneaux proposés à ${who(c)}`,
            fait: `Créneaux envoyés à ${who(c)}`,
            details: chosen.map((s) => agentInstant(s, today)),
            bouton: chosen.length > 1 ? "Proposer ces créneaux" : "Proposer ce créneau",
            ...(body ? { texte: body, max: 500 } : {}),
            chantier: c.id,
          },
          direct: false,
        });
      }

      case "fixer_rendez_vous": {
        const date = needDate(input, "date");
        const time = needTime(input, "heure");
        const at = upcoming(date, time).toISOString();
        const said = (minutes: number) => `${agentInstant(at, today)}, ${minutesSaid(minutes)}`;
        if (typeof input.demande === "string" && input.demande) {
          const { it } = find("demande", "demande", book.demandes);
          const minutes = duration(input, 60);
          return single({
            kind: "rdv_demande",
            args: {
              demande_id: it.id,
              date,
              heure: time,
              ...(minutes === 60 ? {} : { duree: minutes }),
            },
            view: {
              titre: `Accepter la demande de ${who(it)}`,
              fait: `Demande de ${who(it)} acceptée, rendez-vous fixé`,
              details: [it.title, `Rendez-vous ${said(minutes)}`],
              bouton: "Accepter et fixer le rendez-vous",
            },
            direct: false,
          });
        }
        const c = site();
        const planned =
          c.visit && new Date(c.visit.startsAt).getTime() > now.getTime() ? c.visit : null;
        const minutes = duration(input, planned?.minutes ?? 60);
        if (planned || (c.origin === "menao" && c.status === "rdv_planifie")) {
          return single({
            kind: "deplacer_rdv",
            args: { chantier_id: c.id, date, heure: time, duree: minutes },
            view: {
              titre: `${planned ? "Déplacer" : "Fixer"} le rendez-vous avec ${who(c)}`,
              fait: `Rendez-vous avec ${who(c)} ${planned ? "déplacé" : "fixé"}`,
              details: [
                ...about(c),
                ...(planned ? [`Avant : ${agentInstant(planned.startsAt, today)}`] : []),
                `${planned ? "Nouveau : " : ""}${said(minutes)}`,
                ...untold(c),
              ],
              bouton: planned ? "Déplacer le rendez-vous" : "Fixer le rendez-vous",
              chantier: c.id,
            },
            direct: false,
          });
        }
        if (c.origin !== "client") {
          refuse(
            "ce chantier n'attend plus de visite : propose des créneaux dans la conversation, ou bloque un créneau",
          );
        }
        return single({
          kind: "visite",
          args: { chantier_id: c.id, date, heure: time, duree: minutes },
          view: {
            titre: `Visite chez ${who(c)}`,
            fait: `Visite chez ${who(c)} inscrite à l'agenda`,
            details: [...about(c), said(minutes)],
            bouton: "Fixer la visite",
            chantier: c.id,
          },
          direct: false,
        });
      }

      case "annuler_visite": {
        const c = site();
        const { visit } = c;
        if (!visit?.id || new Date(visit.startsAt).getTime() <= now.getTime()) {
          return refuse("aucune visite à venir sur ce chantier");
        }
        const reason = String(input.motif);
        if (!CANCEL[reason]) refuse("motif : empechement, meteo, client ou autre");
        return single({
          kind: "annuler_visite",
          args: { rendez_vous_id: visit.id, motif: reason },
          view: {
            titre: `Annuler la visite chez ${who(c)}`,
            fait: `Visite chez ${who(c)} annulée`,
            details: [
              agentInstant(visit.startsAt, today),
              `Motif : ${CANCEL[reason]}`,
              ...untold(c),
            ],
            bouton: "Annuler la visite",
            chantier: c.id,
          },
          direct: false,
        });
      }

      case "refuser_demande": {
        const { it } = find("demande", "demande", book.demandes);
        const reason = String(input.motif);
        if (!REFUSAL[reason]) refuse("motif inconnu");
        const more = text(input, "precision", 500);
        return single({
          kind: "refuser_demande",
          args: { demande_id: it.id, motif: reason, ...(more ? { precision: more } : {}) },
          view: {
            titre: `Refuser la demande de ${who(it)}`,
            fait: `Demande de ${who(it)} refusée`,
            details: [it.title, `Motif : ${REFUSAL[reason]}`, ...(more ? [more] : [])],
            bouton: "Refuser la demande",
          },
          direct: false,
        });
      }

      case "prevenir_en_route": {
        const c = site();
        if (c.origin === "client") refuse(BY_TEXT);
        const minutes = Number(input.minutes);
        if (!Number.isInteger(minutes) || minutes < 5 || minutes > 180)
          refuse("minutes : de 5 à 180");
        return single({
          kind: "en_route",
          args: { chantier_id: c.id, minutes },
          view: {
            titre: `Prévenir ${who(c)} que vous arrivez`,
            fait: `${who(c)} sait que vous arrivez`,
            details: [`Arrivée dans ${minutesSaid(minutes)}`],
            bouton: "Prévenir",
            chantier: c.id,
          },
          direct: false,
        });
      }

      case "relancer": {
        const c = site();
        if (input.objet === "devis" || input.objet === "renvoyer_devis") {
          const quote = [...book.devis.values()]
            .filter((q) => q.chantierId === c.id && q.status === "envoye")
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
          if (!quote) return refuse("aucun devis en attente de réponse sur ce chantier");
          if (quote.validUntil && quote.validUntil < today) {
            refuse("ce devis a expiré : rouvre-le avec refaire_devis, puis renvoie-le");
          }
          if (input.objet === "devis") {
            return single({
              kind: "relance_devis",
              args: { chantier_id: c.id, devis_id: quote.id },
              view: {
                titre: `Relancer ${who(c)} pour son devis`,
                fait: `${who(c)} relancé pour son devis`,
                details: [
                  ...about(c),
                  ...(quote.validUntil
                    ? [`Devis valable jusqu'au ${agentDay(quote.validUntil, today)}`]
                    : []),
                ],
                bouton: "Relancer le client",
                chantier: c.id,
              },
              direct: false,
            });
          }
          if (c.origin !== "client") refuse("client MENAO : il a son devis dans son espace");
          return single({
            kind: "relancer_devis",
            args: { devis_id: quote.id },
            view: {
              titre: `Renvoyer le devis à ${who(c)}`,
              fait: `Devis renvoyé à ${who(c)}`,
              details: [...about(c), "Par e-mail, avec le lien pour le lire et le signer"],
              bouton: "Renvoyer le devis",
              chantier: c.id,
            },
            direct: false,
          });
        }
        const due = book.impayes.find((i) => i.chantierId === c.id && TRANCHE[i.tranche]);
        if (!due) return refuse("aucun paiement à relancer sur ce chantier");
        return single({
          kind: "relancer_paiement",
          args: { chantier_id: c.id, tranche: due.tranche },
          view: {
            titre: `Relancer ${who(c)}`,
            fait: `Relance envoyée à ${who(c)}`,
            details: [...about(c), `Pour ${TRANCHE[due.tranche]} : ${agentEuros(due.cents)}`],
            bouton: "Envoyer la relance",
            chantier: c.id,
          },
          direct: false,
        });
      }

      case "confirmer_demarrage": {
        const c = site();
        const date = needDate(input, "date");
        const time = needTime(input, "heure");
        const at = upcoming(date, time).toISOString();
        return single({
          kind: "demarrage",
          args: { chantier_id: c.id, date, heure: time },
          view: {
            titre: `Démarrage des travaux chez ${who(c)}`,
            fait: `Démarrage chez ${who(c)} confirmé`,
            details: [...about(c), agentInstant(at, today), ...untold(c)],
            bouton: "Confirmer la date",
            chantier: c.id,
          },
          direct: false,
        });
      }

      case "prevenir_jours_travaux": {
        const c = site();
        if (c.origin === "client") refuse(BY_TEXT);
        return single({
          kind: "prevenir_jours",
          args: { chantier_id: c.id },
          view: {
            titre: `Envoyer les jours de travaux à ${who(c)}`,
            fait: `Jours de travaux envoyés à ${who(c)}`,
            details: about(c),
            bouton: "Prévenir le client",
            chantier: c.id,
          },
          direct: false,
        });
      }

      case "declarer_travaux_termines": {
        const c = site();
        if (c.status !== "en_cours") refuse("seul un chantier en cours peut être déclaré terminé");
        return single({
          kind: "travaux_termines",
          args: { chantier_id: c.id },
          view: {
            titre: `Travaux terminés chez ${who(c)}`,
            fait: `Fin des travaux déclarée chez ${who(c)}`,
            details: [
              ...about(c),
              ...(c.origin === "client" ? [] : ["Le client est invité à faire la réception"]),
            ],
            bouton: "Déclarer terminé",
            chantier: c.id,
          },
          direct: false,
        });
      }

      case "repondre_avis": {
        const { id, it } = find("avis", "avis", book.avis);
        if (it.replied) refuse("cet avis a déjà une réponse");
        const body = needText(input, "texte", 2000);
        return single({
          kind: "repondre_avis",
          args: { avis_id: id, texte: body },
          view: {
            titre: `Réponse à l'avis de ${it.author}`,
            fait: `Réponse à ${it.author} publiée`,
            details: ["Visible de tous sur votre fiche"],
            bouton: "Publier la réponse",
            texte: body,
            max: 2000,
          },
          direct: false,
        });
      }

      case "nouveau_chantier": {
        const title = needText(input, "titre", 300);
        const known =
          typeof input.client === "string" && input.client
            ? find("client", "client", book.clients).it
            : null;
        const added = known ? null : person();
        const name =
          known?.name ?? added?.name ?? refuse("client : son repère au carnet, ou son nom");
        const date = input.date ? needDate(input, "date") : null;
        const time = date ? needTime(input, "heure") : null;
        const minutes = duration(input, 60);
        const at = date && time ? upcoming(date, time).toISOString() : null;
        const address: [string, string | null][] = [
          ["adresse", text(input, "adresse", 200)],
          ["code_postal", text(input, "code_postal", 10)],
          ["ville", text(input, "ville", 120)],
        ];
        return single({
          kind: "nouveau_chantier",
          args: {
            ...(known ? { client_id: known.id } : { client: added?.fields }),
            titre: title,
            ...Object.fromEntries(address.filter(([, value]) => value)),
            ...(date && time ? { visite: { date, heure: time, duree: minutes } } : {}),
          },
          view: {
            titre: `Nouveau chantier : ${name}`,
            fait: `Chantier créé pour ${name}`,
            details: [
              title,
              ...(added?.contact ?? []),
              ...(at ? [`Visite ${agentInstant(at, today)}, ${minutesSaid(minutes)}`] : []),
            ],
            bouton: at ? "Créer et fixer la visite" : "Créer le chantier",
          },
          direct: true,
        });
      }

      case "ajouter_client": {
        const added = person() ?? refuse("il faut au moins un nom ou une société");
        return single({
          kind: "client",
          args: { client: added.fields },
          view: {
            titre: `Ajouter ${added.name} au carnet`,
            fait: `${added.name} ajouté au carnet`,
            details: added.contact,
            bouton: "Ajouter",
          },
          direct: true,
        });
      }

      case "bloquer_creneau": {
        const date = needDate(input, "date");
        const start = needTime(input, "debut");
        const end = needTime(input, "fin");
        if (timeToMinutes(end) <= timeToMinutes(start))
          refuse("fin : après le début, le même jour");
        const label = text(input, "motif", 80);
        const place = text(input, "lieu", 120);
        const until = input.chaque_semaine_jusquau
          ? needDate(input, "chaque_semaine_jusquau")
          : null;
        return single({
          kind: "bloquer",
          args: {
            date,
            debut: start,
            fin: end,
            ...(label ? { motif: label } : {}),
            ...(place ? { lieu: place } : {}),
            ...(until ? { jusquau: until } : {}),
          },
          view: {
            titre: "Bloquer un créneau",
            fait: "Créneau bloqué",
            details: [
              `${agentDay(date, today)}, de ${agentTime(start)} à ${agentTime(end)}`,
              ...(until ? [`Chaque semaine jusqu'au ${agentDay(until, today)}`] : []),
              ...([label, place].filter(Boolean).length
                ? [[label, place].filter(Boolean).join(" · ")]
                : []),
            ],
            bouton: "Bloquer",
          },
          direct: true,
        });
      }

      case "liberer_creneau": {
        const { id, it } = find("creneau", "creneau", book.creneaux);
        if (it.weekly) {
          refuse(
            "créneau répété chaque semaine : l'artisan choisit dans l'agenda ce jour seulement, ou toute la série",
          );
        }
        return single({
          kind: "liberer",
          args: { id },
          view: {
            titre: it.caller ? `Retirer le rendez-vous avec ${it.caller}` : "Libérer le créneau",
            fait: it.caller ? `Rendez-vous avec ${it.caller} retiré` : "Créneau libéré",
            details: [
              agentInstant(it.startsAt, today),
              ...(it.label ? [it.label] : []),
              ...(it.caller ? [UNTOLD] : []),
            ],
            bouton: it.caller ? "Retirer de l'agenda" : "Libérer",
          },
          // Quelqu'un attend l'artisan ce jour-là : il confirme.
          direct: !it.caller,
        });
      }

      case "poser_absence": {
        const from = needDate(input, "du");
        const to = needDate(input, "au");
        if (to < from) refuse("au : le même jour ou après");
        const label = text(input, "motif", 80);
        return single({
          kind: "absence",
          args: { du: from, au: to, ...(label ? { motif: label } : {}) },
          view: {
            titre: "Poser une absence",
            fait: "Absence posée",
            details: [
              from === to
                ? agentDay(from, today)
                : `Du ${agentDay(from, today)} au ${agentDay(to, today)}`,
              ...(label ? [label] : []),
            ],
            bouton: "Poser l'absence",
          },
          direct: true,
        });
      }

      case "retirer_absence": {
        const { id, it } = find("absence", "absence", book.absences);
        return single({
          kind: "retirer_absence",
          args: { id },
          view: {
            titre: "Retirer une absence",
            fait: "Absence retirée",
            details: [
              it.startsOn === it.endsOn
                ? agentDay(it.startsOn, today)
                : `Du ${agentDay(it.startsOn, today)} au ${agentDay(it.endsOn, today)}`,
              ...(it.label ? [it.label] : []),
            ],
            bouton: "Retirer",
          },
          direct: true,
        });
      }

      case "planifier_travaux": {
        const c = site();
        const days = [
          ...new Set(
            (Array.isArray(input.jours) ? input.jours : []).map(
              (d) => agentDate(d) ?? refuse("jours : AAAA-MM-JJ"),
            ),
          ),
        ].sort();
        if (days.length === 0 || days.length > 60) refuse("jours : de 1 à 60");
        if ((days[0] ?? "") < today) refuse("jours : à partir d'aujourd'hui");
        const start = input.debut ? needTime(input, "debut") : "08:00";
        const end = input.fin ? needTime(input, "fin") : "17:00";
        if (timeToMinutes(end) <= timeToMinutes(start)) refuse("fin : après le début");
        const first = days[0] ?? today;
        const last = days.at(-1) ?? first;
        const whole = days.every((d, at) => at === 0 || d === addDays(days[at - 1] ?? d, 1));
        return single({
          kind: "jours_travaux",
          args: { chantier_id: c.id, jours: days, debut: start, fin: end },
          view: {
            titre: `Jours de travaux chez ${who(c)}`,
            fait: `Jours de travaux inscrits chez ${who(c)}`,
            details: [
              days.length === 1
                ? agentDay(first, today)
                : whole
                  ? `${days.length} jours, du ${agentDay(first, today)} au ${agentDay(last, today)}`
                  : `${days.length} jours : ${days
                      .slice(0, 6)
                      .map((d) => agentDay(d, today))
                      .join(", ")}${days.length > 6 ? "…" : ""}`,
              `De ${agentTime(start)} à ${agentTime(end)}`,
            ],
            bouton: "Inscrire",
            chantier: c.id,
          },
          direct: true,
        });
      }

      case "pause_demandes": {
        const paused = input.en_pause === true;
        return single({
          kind: "pause",
          args: { en_pause: paused },
          view: {
            titre: paused ? "Mettre les demandes en pause" : "Reprendre les demandes",
            fait: paused ? "Demandes en pause" : "Demandes reprises",
            details: [
              paused
                ? "Aucune nouvelle demande ne vous est envoyée"
                : "Vous recevez de nouveau des demandes",
            ],
            bouton: paused ? "Mettre en pause" : "Reprendre",
          },
          direct: true,
        });
      }

      case "noter": {
        const body = needText(input, "texte", input.pour === "equipe" ? 2000 : 5000);
        if (input.pour !== "equipe" && input.pour !== "visite") {
          const c = input.chantier ? site() : null;
          const folk = !c && input.client ? find("client", "client", book.clients) : null;
          const linked = c ? `${c.title}, ${who(c)}` : (folk?.it.name ?? null);
          return single({
            kind: "note_carnet",
            args: {
              texte: body,
              ...(c ? { chantier_id: c.id } : {}),
              ...(folk ? { client_id: folk.id } : {}),
            },
            view: {
              titre: "Garder dans Mes notes",
              fait: "C'est dans Mes notes",
              details: linked ? [body, linked] : [body],
              bouton: "Garder",
              lien: { ecran: "notes" },
              ...(c ? { chantier: c.id } : {}),
            },
            direct: true,
          });
        }
        const c = site();
        const visit = input.pour === "visite";
        if (visit && !c.visit) refuse("aucune visite sur ce chantier : garde une note de carnet");
        return single({
          kind: visit ? "note_visite" : "note_chantier",
          args: { chantier_id: c.id, texte: body },
          view: {
            titre: visit ? `Note de visite chez ${who(c)}` : `Note d'équipe sur ${c.title}`,
            fait: visit
              ? `Note de visite gardée chez ${who(c)}`
              : `Note d'équipe gardée sur ${c.title}`,
            details: [body],
            bouton: "Garder",
            chantier: c.id,
          },
          direct: true,
        });
      }

      case "noter_depense": {
        const piece = input.fichier ? find("fichier", "fichier", book.fichiers).it : null;
        if (piece?.kind === "video") refuse("fichier : une photo ou un document attendu");
        const read = piece?.reading ?? null;
        const lu = read?.fields ?? {};
        const said = input.montant === undefined ? null : Number(input.montant);
        const amount = said === null ? null : Math.round(said * 100);
        if (amount !== null && !(Number.isFinite(amount) && amount >= 1 && amount <= 100_000_000)) {
          refuse("montant : en euros, plus grand que zéro");
        }
        const net =
          lu.totalHtCents !== undefined && lu.totalTvaCents !== undefined
            ? { ht: lu.totalHtCents, tva: lu.totalTvaCents }
            : null;
        const legible =
          read !== null &&
          net !== null &&
          !read.warnings.includes("illisible") &&
          !read.warnings.includes("autre_document");
        if (piece && !legible && amount === null) {
          refuse(
            read?.warnings.includes("autre_document")
              ? "ce fichier n'est ni un ticket ni une facture : ne note pas de dépense"
              : "montants illisibles sur ce fichier : demande-lui le montant payé, ou une photo plus nette",
          );
        }
        if (!piece && amount === null) refuse("montant : en euros, plus grand que zéro");
        // Le taux ne se devine pas : sans lui, tout reste hors TVA, à compléter avec le ticket.
        const rate = typeof input.tva === "number" ? Math.round(input.tva * 100) : null;
        if (rate !== null && ![0, 210, 550, 1000, 2000].includes(rate))
          refuse("tva : taux inconnu");
        const paper = legible ? net : null;
        const cents = paper ? paper.ht + paper.tva : (amount as number);
        const ht = paper ? paper.ht : Math.round((cents * 10_000) / (10_000 + (rate ?? 0)));
        if (cents < 1) refuse("montant : en euros, plus grand que zéro");
        const title =
          text(input, "objet", 140) ??
          (legible ? lu.title : undefined) ??
          needText(input, "objet", 140);
        const supplier =
          text(input, "fournisseur", 120) ?? (legible ? lu.supplierName : null) ?? null;
        const category =
          EXPENSE_CATEGORIES.find((k) => k === input.categorie) ??
          (legible ? lu.category : null) ??
          null;
        const c = typeof input.chantier === "string" && input.chantier ? site() : null;
        const written = legible && lu.issuedOn && lu.issuedOn <= today ? lu.issuedOn : null;
        const day = written ?? (input.date ? needDate(input, "date") : today);
        if (day > today) refuse("date : aujourd'hui ou avant");
        const due = input.a_payer_le
          ? needDate(input, "a_payer_le")
          : legible && !lu.paid
            ? (lu.dueOn ?? null)
            : null;
        if (due && due < day) refuse("a_payer_le : après l'achat");
        const lines = legible ? read.lines : [];
        const unsure = legible && read.warnings.includes("totaux_incoherents");
        const missingVat = !paper && rate === null;
        return single({
          kind: "depense",
          args: {
            ...(c ? { chantier_id: c.id } : {}),
            depense: {
              title,
              ...(supplier ? { supplier_name: supplier } : {}),
              ...(legible && lu.reference ? { reference: lu.reference } : {}),
              ...(category ? { category } : {}),
              kind: (legible ? lu.kind : undefined) ?? "ticket",
              issued_on: day,
              ...(due ? { due_on: due } : { paid_on: (legible ? lu.paidOn : undefined) ?? day }),
              ...(c ? { chantier_id: c.id } : {}),
              total_ht_cents: ht,
              total_tva_cents: cents - ht,
              ...(missingVat ? { notes: "TVA à compléter avec le ticket." } : {}),
            },
            ...(lines.length
              ? {
                  lignes: lines.map((l) => ({
                    designation: l.designation,
                    reference: l.reference,
                    quantity_milli: l.quantityMilli,
                    unit: l.unit,
                    unit_price_ht_cents: l.unitPriceHtCents,
                    total_ht_cents: l.totalHtCents,
                  })),
                }
              : {}),
          },
          view: {
            titre: "Noter une dépense",
            fait: "Dépense notée",
            details: [
              [`${agentEuros(cents)} TTC`, title, supplier].filter(Boolean).join(" · "),
              [
                category ? EXPENSE_SAID[category] : null,
                day === today ? "aujourd'hui" : agentDay(day, today),
                due ? `à payer le ${agentDay(due, today)}` : null,
              ]
                .filter(Boolean)
                .join(" · "),
              ...(c ? [`Chantier : ${c.title}`] : []),
              ...(missingVat
                ? ["TVA à compléter avec le ticket"]
                : [`Dont TVA ${agentEuros(cents - ht)}`]),
              ...(piece
                ? [
                    `${piece.kind === "document" ? "Document gardé" : "Photo gardée"} avec la dépense`,
                  ]
                : []),
              ...(unsure ? ["Le total ne tombe pas juste sur la pièce : à vérifier"] : []),
            ],
            bouton: "Noter",
            ...(c ? { chantier: c.id } : {}),
          },
          direct: true,
          ...(piece ? { fichiers: { ids: [piece.id], dossier: "depense" as const } } : {}),
          ...(piece?.fresh ? { demande: true as const } : {}),
        });
      }

      case "ranger_photos": {
        const c = site();
        const wanted = Array.isArray(input.photos) ? input.photos : [];
        const pieces = [...new Set(wanted)].map((ref) => {
          const id = typeof ref === "string" ? refs.id("fichier", ref) : null;
          return (
            (id ? book.fichiers.get(id) : undefined) ??
            refuse(`photos : ${String(ref)} n'est pas une photo jointe`)
          );
        });
        if (pieces.length === 0 || pieces.length > AGENT_FILE_ROWS_MAX) {
          refuse("photos : au moins une photo jointe");
        }
        if (pieces.some((p) => p.kind === "document")) {
          refuse("photos : un document ne se range pas avec les photos");
        }
        const n = pieces.length;
        const photos = n > 1 ? `${n} photos` : "1 photo";
        const follow = JOURNAL.has(c.status);
        return single({
          kind: "photos_chantier",
          args: { chantier_id: c.id },
          view: {
            titre: `Ranger ${photos} dans ${c.title}`,
            fait: `${photos} ${n > 1 ? "rangées" : "rangée"} dans ${c.title}`,
            details: [
              follow ? "Dans le suivi du chantier" : "Avec la visite",
              ...(c.origin === "menao" ? [`${who(c)} les verra aussi`] : []),
            ],
            bouton: "Ranger",
            chantier: c.id,
          },
          // Hors MENAO, personne d'autre que son équipe ne les voit.
          direct: c.origin === "client",
          fichiers: { ids: pieces.map((p) => p.id), dossier: follow ? "suivi" : "visite" },
        });
      }

      case "affecter_equipe": {
        const c = site();
        const { team } = c;
        if (!team) return refuse("lis d'abord ce chantier avec voir_chantier : il donne l'équipe");
        const people = (key: string) =>
          (Array.isArray(input[key]) ? (input[key] as unknown[]) : []).map((ref) => {
            const id = refs.id("equipier", String(ref));
            const name = id ? book.equipe.get(id) : undefined;
            return id && name ? { id, name } : refuse(`${key} : repère d'équipe inconnu (E-…)`);
          });
        const added = people("ajouter").filter((p) => !team.includes(p.id));
        const removed = people("retirer").filter((p) => team.includes(p.id));
        if (added.length + removed.length === 0) {
          refuse("rien à changer : l'équipe de ce chantier est déjà ainsi");
        }
        const names = (list: { name: string }[]) => list.map((p) => p.name).join(", ");
        return single({
          kind: "equipe",
          args: {
            chantier_id: c.id,
            ajouter: added.map((p) => p.id),
            retirer: removed.map((p) => p.id),
          },
          view: {
            titre: `Équipe du chantier de ${who(c)}`,
            fait: `Équipe du chantier de ${who(c)} mise à jour`,
            details: [
              ...about(c),
              ...(added.length ? [`Sur le chantier : ${names(added)}`] : []),
              ...(removed.length ? [`Retiré du chantier : ${names(removed)}`] : []),
              ...(added.length ? ["MENAO prévient les personnes ajoutées"] : []),
            ],
            bouton: "Confirmer l'équipe",
            chantier: c.id,
          },
          direct: false,
        });
      }

      case "ecrire_courrier": {
        const old = input.courrier ? find("courrier", "courrier", book.courriers) : null;
        const c = input.chantier ? site() : null;
        const folk = !c && input.client ? find("client", "client", book.clients) : null;
        const own = input.au_client === true;
        const name =
          text(input, "destinataire", 120) ??
          (own ? (c?.client ?? folk?.it.name) : null) ??
          old?.it.recipient ??
          refuse("destinataire : à qui est ce courrier ?");
        const given = Array.isArray(input.adresse)
          ? input.adresse.map((l) => String(l).trim()).filter(Boolean)
          : [];
        const address = given.length ? given.slice(0, 6) : (old?.it.address ?? []);
        const subject = text(input, "objet", 200) ?? old?.it.subject ?? refuse("objet attendu");
        const body = text(input, "texte", LETTER_MAX) ?? old?.it.body ?? refuse("texte attendu");
        const chantierId = c?.id ?? old?.it.chantierId;
        const clientId = folk?.id ?? old?.it.clientId;
        return single({
          kind: "courrier",
          args: {
            ...(old ? { courrier_id: old.id, le: old.it.dated } : {}),
            nom: name,
            adresse: address,
            au_client: own,
            objet: subject,
            texte: body,
            ...(chantierId ? { chantier_id: chantierId } : {}),
            ...(clientId ? { client_id: clientId } : {}),
          },
          view: {
            titre: `Courrier à ${name}`,
            fait: old ? `Courrier à ${name} repris` : `Courrier à ${name} écrit`,
            details: [subject, ...(address.length || own ? [] : ["Adresse à compléter"])],
            bouton: "Garder ce courrier",
          },
          direct: true,
        });
      }

      case "donner_consigne": {
        const { id, it: name } = find("equipier", "personne", book.equipe);
        const c = typeof input.chantier === "string" && input.chantier ? site() : null;
        if (c?.team && !c.team.includes(id) && !book.chefs.has(id)) {
          refuse(`${name} n'est pas sur ce chantier : propose d'abord affecter_equipe`);
        }
        const body = needText(input, "texte", INSTRUCTION_MAX);
        const day = input.date ? needDate(input, "date") : today;
        if (day < today) refuse("date : un jour à venir");
        return single({
          kind: "consigne",
          args: { user_id: id, texte: body, pour_le: day, ...(c ? { chantier_id: c.id } : {}) },
          view: {
            titre: `Consigne pour ${name}`,
            fait: `Consigne donnée à ${name}`,
            details: [
              body,
              day === today ? "Pour aujourd'hui" : `Pour ${agentDay(day, today)}`,
              ...(c ? [c.title] : []),
            ],
            bouton: "Donner la consigne",
            ...(c ? { chantier: c.id } : {}),
          },
          direct: true,
        });
      }

      case "consigne_faite": {
        const { id, it } = find("consigne", "consigne", book.consignes);
        if (it.done) refuse("déjà cochée");
        const note = text(input, "mot", INSTRUCTION_NOTE_MAX);
        return single({
          kind: "consigne_faite",
          args: { id, ...(note ? { mot: note } : {}) },
          view: {
            titre: "Cocher la consigne",
            fait: "Consigne faite",
            details: [it.text, ...(note ? [`« ${note} »`] : [])],
            bouton: "C'est fait",
          },
          direct: true,
        });
      }

      case "rappel": {
        const body = needText(input, "texte", 300);
        const at = upcoming(needDate(input, "date"), needTime(input, "heure")).toISOString();
        const c = typeof input.chantier === "string" && input.chantier ? site() : null;
        return single({
          kind: "rappel",
          args: { texte: body, le: at, ...(c ? { chantier_id: c.id } : {}) },
          view: {
            titre: "Programmer un rappel",
            fait: "Rappel programmé",
            details: [body, agentInstant(at, today), ...(c ? [c.title] : [])],
            bouton: "Programmer",
            ...(c ? { chantier: c.id } : {}),
          },
          direct: true,
        });
      }

      case "retirer_rappel": {
        const { id, it } = find("rappel", "rappel", book.rappels);
        return single({
          kind: "retirer_rappel",
          args: { id },
          view: {
            titre: "Retirer un rappel",
            fait: "Rappel retiré",
            details: [it.text, agentInstant(it.at, today)],
            bouton: "Retirer",
          },
          direct: true,
        });
      }

      case "noter_habitude": {
        const old = input.habitude ? find("habitude", "habitude", book.habitudes) : null;
        const habit = habitFrom(input);
        return single({
          kind: "habitude",
          args: { ...habit, ...(old ? { id: old.id } : {}) },
          view: {
            titre: old ? "Changer une habitude" : "Prendre une habitude",
            fait: old ? "Habitude changée" : "C'est une habitude",
            details: [habit.titre, habitRhythmSaid(habit.rythme, habit.heure)],
            bouton: "C'est ça",
            lien: { ecran: "habitudes" },
          },
          direct: true,
        });
      }

      case "arreter_habitude": {
        const { id, it } = find("habitude", "habitude", book.habitudes);
        const said = [it.titre, habitRhythmSaid(it.rythme, it.heure)];
        if (input.faire === "retirer") {
          return single({
            kind: "retirer_habitude",
            args: { id },
            view: {
              titre: "Retirer une habitude",
              fait: "Habitude retirée",
              details: said,
              bouton: "Retirer",
            },
            direct: true,
          });
        }
        const back = input.faire === "reprendre";
        if (it.actif === back) refuse(back ? "elle est déjà en route" : "elle est déjà en pause");
        return single({
          kind: "habitude_pause",
          args: { id, actif: back },
          view: {
            titre: back ? "Reprendre une habitude" : "Mettre une habitude en pause",
            fait: back ? "Habitude reprise" : "Habitude en pause",
            details: said,
            bouton: back ? "Reprendre" : "Mettre en pause",
            lien: { ecran: "habitudes" },
          },
          direct: true,
        });
      }

      case "retenir": {
        const body = needText(input, "texte", 240);
        const old = input.remplace ? find("memoire", "remplace", book.memoire) : null;
        if ([...book.memoire.values()].some((m) => m.texte.toLowerCase() === body.toLowerCase())) {
          refuse("c'est déjà retenu");
        }
        const c = typeof input.chantier === "string" && input.chantier ? site() : null;
        const card =
          !c && typeof input.client === "string" && input.client
            ? find("client", "client", book.clients).it
            : null;
        const topic = AGENT_MEMORY_TOPICS.find((t) => t === input.sujet) ?? "habitude";
        if (!c && !card && (topic === "client" || topic === "chantier")) {
          refuse("donne le repère du client ou du chantier concerné");
        }
        // Dit d'un client de l'entreprise : gardé avec lui, pour ses prochains chantiers.
        const clientId = card?.id ?? (topic === "client" ? c?.clientId : null) ?? null;
        const about = card?.name ?? (c ? who(c) : null);
        const keep: AgentAction = {
          kind: "retenir",
          args: {
            texte: body,
            sujet: clientId ? "client" : c ? "chantier" : topic,
            ...(clientId ? { client_id: clientId } : c ? { chantier_id: c.id } : {}),
          },
          view: {
            titre: "Retenir",
            fait: "C'est retenu",
            details: [about ? `${about} : ${body}` : body],
            bouton: "Retenir",
          },
          direct: true,
        };
        return {
          ok: true,
          actions: [
            ...(old
              ? [
                  {
                    kind: "oublier" as const,
                    args: { id: old.id },
                    view: {
                      titre: "Oublier",
                      fait: "C'est oublié",
                      details: [old.it.texte],
                      bouton: "Oublier",
                    },
                    direct: true,
                  },
                ]
              : []),
            keep,
          ],
        };
      }

      case "oublier": {
        const { id, it } = find("memoire", "memoire", book.memoire);
        return single({
          kind: "oublier",
          args: { id },
          view: { titre: "Oublier", fait: "C'est oublié", details: [it.texte], bouton: "Oublier" },
          direct: true,
        });
      }

      case "regler_secretaire": {
        const actions: AgentAction[] = [];
        if (typeof input.en_pause === "boolean") {
          actions.push({
            kind: "secretaire_pause",
            args: { en_pause: input.en_pause },
            view: {
              titre: input.en_pause
                ? "Mettre la réponse au téléphone en pause"
                : "Reprendre les appels",
              fait: input.en_pause ? "Réponse au téléphone en pause" : "Appels repris",
              details: [],
              bouton: input.en_pause ? "Mettre en pause" : "Reprendre",
            },
            direct: true,
          });
        }
        const rule = text(input, "consigne", 600);
        if (rule) {
          actions.push({
            kind: "secretaire_consigne",
            args: { texte: rule },
            view: {
              titre: "Consigne pour les appels",
              fait: "Consigne ajoutée pour les appels",
              details: [rule],
              bouton: "Ajouter la consigne",
            },
            // Suivie avec tous les appelants : l'artisan la relit d'abord.
            direct: false,
          });
        }
        return actions.length ? { ok: true, actions } : refuse("en_pause ou consigne attendu");
      }

      case "appel_traite": {
        const { id, it } = find("appel", "appel", book.appels);
        if (it.done) refuse("cet appel est déjà traité");
        return single({
          kind: "appel_traite",
          args: { appel_id: id, traite: true },
          view: {
            titre: "Marquer l'appel comme traité",
            fait: "Appel traité",
            details: [it.caller],
            bouton: "Marquer traité",
          },
          direct: true,
        });
      }

      default: {
        const kit = { input, book, refs, today, heard, newId, find, site, who, about, person };
        return (
          prepareAgentMoney(tool, kit) ??
          prepareAgentWork(tool, kit) ??
          refuse("ce n'est pas un geste")
        );
      }
    }
  }

  try {
    return prepare();
  } catch (error) {
    if (error instanceof AgentRefusal) return { ok: false, error: error.message };
    throw error;
  }
}
