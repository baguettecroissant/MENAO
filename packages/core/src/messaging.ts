/**
 * Messagerie par chantier (F-40), entre le particulier et l'artisan : texte, photos et documents
 * PDF. Elle existe dès que le chantier existe (demande acceptée) et devient en lecture seule si
 * le chantier est annulé ou le devis refusé. Mêmes règles en base (migration messagerie). Sans
 * import : module aussi chargé par Deno (process-upload). ADR 0031.
 */

export const MESSAGE_MAX_LENGTH = 2000;
/** Envois de messages texte : 30 par minute et par compte au plus. */
export const MESSAGE_RATE_LIMIT = { max: 30, windowSeconds: 60 } as const;
/** Pièces jointes d'une conversation : 200 au plus. */
export const MAX_MESSAGE_ATTACHMENTS = 200;

/**
 * Types de messages du fil. « note » : note interne à l'entreprise (table chantier_notes), jamais
 * montrée au particulier (F-331).
 */
export type MessageKind =
  "texte" | "photo" | "fichier" | "vocal" | "creneaux" | "demande_photos" | "note";

/** Vocal : 2 minutes au plus (F-331), 5 Mo au plus. */
export const VOICE_MAX_SECONDS = 120;
export const VOICE_MAX_BYTES = 5 * 1024 * 1024;
/** Créneaux proposés dans le fil : 1 à 3. */
export const MAX_CONVERSATION_SLOTS = 3;
/** Réponses toutes faites : 20 au plus, titre de 60 caractères, texte de 1 000. */
export const MAX_MESSAGE_TEMPLATES = 20;
export const TEMPLATE_TITLE_MAX = 60;
export const TEMPLATE_BODY_MAX = 1000;

/** Conversation en lecture seule : chantier annulé ou devis refusé (app.conversation_closed). */
export function conversationClosed(status: string): boolean {
  return status === "annule" || status === "devis_refuse";
}

/**
 * Blocage entre les deux parties (F-344, conversation_block_state) : écriture bloquée d'un côté ou
 * de l'autre, blocage posé par son propre côté, droit de bloquer (particulier, patron ou chef).
 */
export type ConversationBlock = { blocked: boolean; byMe: boolean; canBlock: boolean };

/** Aucun blocage et rien à bloquer : exemples, client sans compte. */
export const NO_CONVERSATION_BLOCK: ConversationBlock = {
  blocked: false,
  byMe: false,
  canBlock: false,
};

/** Ligne de conversation_block_state ; absente ou en échec : la base garde le verrou. */
export function conversationBlock(
  row: { blocked: boolean; blocked_by_me: boolean; can_block: boolean } | null | undefined,
): ConversationBlock {
  if (!row) return NO_CONVERSATION_BLOCK;
  return { blocked: row.blocked, byMe: row.blocked_by_me, canBlock: row.can_block };
}

/** Pourquoi l'écriture est fermée ; null : on peut écrire. */
export type ConversationLock = "bloque_par_moi" | "chantier" | "bloque" | null;

/**
 * Son propre blocage d'abord (il se lève d'un geste), puis le chantier fermé, puis le blocage de
 * l'autre, annoncé sans le nommer.
 */
export function conversationLock(status: string, block: ConversationBlock): ConversationLock {
  if (block.byMe) return "bloque_par_moi";
  if (conversationClosed(status)) return "chantier";
  return block.blocked ? "bloque" : null;
}

/** Type de message d'une pièce jointe, selon le type réel du fichier (packages/core : files.ts). */
export function messageAttachmentKind(type: "pdf" | "jpeg" | "png"): Exclude<MessageKind, "texte"> {
  return type === "pdf" ? "fichier" : "photo";
}

/** Conteneur audio d'un vocal, d'après ses premiers octets : AAC (MP4/M4A) ou WebM (Firefox). */
export type VoiceContainer = "mp4" | "webm";

export function detectVoiceContainer(bytes: Uint8Array): VoiceContainer | null {
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 && // f
    bytes[5] === 0x74 && // t
    bytes[6] === 0x79 && // y
    bytes[7] === 0x70 // p
  ) {
    return "mp4";
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return "webm";
  }
  return null;
}

/** Durée d'un vocal, en secondes entières (1 à 120), ou null si elle est hors limites. */
export function voiceDuration(seconds: number): number | null {
  if (!Number.isFinite(seconds)) return null;
  const rounded = Math.max(1, Math.round(seconds));
  return seconds > 0 && rounded <= VOICE_MAX_SECONDS ? rounded : null;
}

/** « 0:24 », « 1:05 ». */
export function formatVoiceDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export type MessageTemplate = { title: string; body: string };

/**
 * Réponses toutes faites de départ (F-331), tant que le patron n'a rien enregistré. {prénom} et
 * {date de visite} se remplissent à l'envoi (fillMessageTemplate).
 */
export const DEFAULT_MESSAGE_TEMPLATES: readonly MessageTemplate[] = [
  {
    title: "Confirmer la visite",
    body: "C'est noté {prénom}, je passe {date de visite}. À bientôt !",
  },
  {
    title: "J'arrive en retard",
    body: "Je suis retenu sur un chantier, j'arrive avec 20 minutes de retard. Désolé !",
  },
  {
    title: "Devis en préparation",
    body: "Merci pour la visite {prénom}, je vous envoie le devis d'ici 48 h.",
  },
  {
    title: "Demander des photos",
    body: "Pouvez-vous m'envoyer 2 ou 3 photos, dont une de loin ? Ça m'aide à préparer la visite.",
  },
  {
    title: "Fin de chantier",
    body: "Les travaux sont terminés. Merci de votre confiance, un avis sur MENAO m'aiderait beaucoup.",
  },
  {
    title: "Pas disponible",
    body: "Je suis complet en ce moment, je reviens vers vous dès que j'ai une date.",
  },
];

/** Réponses enregistrées valides (titre et texte non vides, limites respectées), sinon null. */
export function parseMessageTemplates(value: unknown): MessageTemplate[] | null {
  if (!Array.isArray(value)) return null;
  const out: MessageTemplate[] = [];
  for (const item of value.slice(0, MAX_MESSAGE_TEMPLATES)) {
    if (!item || typeof item !== "object") continue;
    const { title, body } = item as Record<string, unknown>;
    if (typeof title !== "string" || typeof body !== "string") continue;
    const t = title.trim();
    const b = body.trim();
    if (t && b && t.length <= TEMPLATE_TITLE_MAX && b.length <= TEMPLATE_BODY_MAX) {
      out.push({ title: t, body: b });
    }
  }
  return out;
}

/** Réponses de l'entreprise : celles du patron, sinon celles de départ. */
export function messageTemplates(saved: unknown): MessageTemplate[] {
  return saved === null || saved === undefined
    ? [...DEFAULT_MESSAGE_TEMPLATES]
    : (parseMessageTemplates(saved) ?? [...DEFAULT_MESSAGE_TEMPLATES]);
}

/**
 * Remplit {prénom} et {date de visite}. Sans prénom, il disparaît avec l'espace qui le précède ;
 * sans visite prévue, « à la date convenue ».
 */
export function fillMessageTemplate(
  body: string,
  values: { firstName?: string | null; visit?: string | null },
): string {
  const firstName = values.firstName?.trim() ?? "";
  const visit = values.visit?.trim() || "à la date convenue";
  let text = body.replace(/\{date de visite\}/gi, visit);
  text = firstName
    ? text.replace(/\{pr[ée]nom\}/gi, firstName)
    : text.replace(/\s*\{pr[ée]nom\}/gi, "");
  return text.replace(/ {2,}/g, " ").trim();
}
