// Préparation d'un appel de la secrétaire dédiée de l'artisan, commune à l'appel d'essai depuis le
// site (voice-session, ADR 0232) et aux vrais appels reçus sur un numéro de la secrétaire
// (voice-assistant, « assistant-request », F-274, ADR 0470) : mêmes variables de l'appel, même voix
// choisie, même jeton signé qui dit pour quel artisan les outils agissent. Lot 4 (F-277, ADR 0473) :
// phrase d'accueil, urgences, SMS, démarchage et fermeture en variables de l'appel.
// Aucune donnée personnelle dans les journaux.
import { parseAiAgents } from "../../../packages/core/src/ai-agents.ts";
import {
  secretaryAssistantOverrides,
  secretaryVoice,
} from "../../../packages/core/src/secretary-voice.ts";
import {
  secretaryGreeting,
  secretaryUrgentDestination,
} from "../../../packages/core/src/secretary-rules.ts";
import {
  artisanOpening,
  closedUntilSpoken,
  secretaryHoursText,
  signVoiceSession,
} from "../../../packages/core/src/voice-assistant.ts";

/** Contexte rendu par `voice_secretary_context` (et par `voice_secretary_resolve`). */
export type SecretaryCallContext = {
  entreprise?: string;
  metiers?: string;
  zone?: string;
  horaires?: unknown;
  absences?: unknown;
  consignes?: string | null;
  rendez_vous?: boolean;
  voix?: string;
  droits?: unknown;
  /** Lot 4 (F-277) : réglages de la maquette validée. */
  accueil?: string | null;
  urgences?: boolean;
  numero_urgence?: string | null;
  ligne?: string | null;
  mode_renvoi?: "sans_reponse" | "toujours" | null;
  sms?: boolean;
  filtre?: boolean;
  annonce_ferme?: boolean;
};

const record = (value: unknown) =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};

/** Horaires du contexte (`jour` de 1 = lundi à 7 = dimanche) au format du cœur. */
function contextHours(raw: unknown) {
  return (Array.isArray(raw) ? raw : []).flatMap((item) => {
    const r = record(item);
    return typeof r.jour === "number" && typeof r.debut === "string" && typeof r.fin === "string"
      ? [{ weekday: r.jour, start: r.debut, end: r.fin }]
      : [];
  });
}

function contextAbsences(raw: unknown) {
  return (Array.isArray(raw) ? raw : []).flatMap((item) => {
    const r = record(item);
    return typeof r.debut === "string" && typeof r.fin === "string"
      ? [{ startsOn: r.debut, endsOn: r.fin }]
      : [];
  });
}

/**
 * Variables du lot 4 (F-277, ADR 0473) : `accueil` (première phrase), `transfert` (une urgence peut
 * être passée à l'artisan : vrai appel seulement), `sms` (confirmation au client : vrai appel
 * seulement), `filtre` (démarchage écarté), `ouvert` et `ouvert_texte` (fermé et annoncé : « fermé
 * jusqu'à lundi huit heures » ; ouvert, ou annonce coupée par l'artisan : « oui » et vide).
 */
export function secretaryRuleVariables(
  context: SecretaryCallContext,
  options: { phone: boolean; caller?: string | null; now?: Date },
) {
  const now = options.now ?? new Date();
  const destination = secretaryUrgentDestination({
    enabled: context.urgences !== false,
    urgentPhone: context.numero_urgence ?? null,
    forwardLine: context.ligne ?? null,
    forwardMode: context.mode_renvoi ?? null,
    caller: options.caller ?? null,
  });
  const opening = artisanOpening({
    hours: contextHours(context.horaires),
    absences: contextAbsences(context.absences),
    now,
  });
  const closed = context.annonce_ferme !== false && !opening.open;
  return {
    accueil: secretaryGreeting(
      context.accueil,
      context.entreprise ?? "",
      secretaryVoice(context.voix).name,
    ),
    transfert: options.phone && destination ? "oui" : "non",
    sms: options.phone && context.sms !== false ? "oui" : "non",
    filtre: context.filtre === false ? "non" : "oui",
    ouvert: closed ? "non" : "oui",
    ouvert_texte: closed ? closedUntilSpoken(opening.next, now) : "",
  };
}

/**
 * Droits de la formule et surcharges Vapi de l'appel (`variableValues` et `voice`). `appelant` :
 * numéro de l'appelant tel que la secrétaire le relit, vide pour l'appel d'essai ou un numéro
 * masqué ; `caller` : ce numéro au format E.164 (vrai appel), pour savoir si une urgence peut lui
 * être passée ; `phone` : vrai appel sur la ligne (transfert et SMS possibles).
 */
export async function secretaryCallSetup(
  secret: string,
  artisanId: string,
  context: SecretaryCallContext,
  options: {
    minutes: number;
    appelant?: string;
    phone?: boolean;
    caller?: string | null;
    /** Moment de l'appel (ouvert ou fermé) : maintenant, sauf pour le banc d'essai (F-278). */
    now?: Date;
  },
) {
  const rights = parseAiAgents(context.droits);
  const session = await signVoiceSession(secret, artisanId, Date.now() + options.minutes * 60_000);
  const hours = secretaryHoursText(context.horaires);
  const overrides = secretaryAssistantOverrides(context.voix, {
    jeton: session,
    entreprise: context.entreprise ?? "",
    metiers: context.metiers || "non précisés",
    zone: context.zone || "non précisée",
    horaires: hours || "non renseignés",
    consignes: context.consignes || "aucune",
    rendez_vous: context.rendez_vous === false || !hours ? "non" : "oui",
    mode: rights.remainingSeconds > 0 ? "complet" : "message",
    appelant: options.appelant ?? "",
    ...secretaryRuleVariables(context, {
      phone: options.phone === true,
      caller: options.caller ?? null,
      now: options.now,
    }),
  });
  return { rights, overrides };
}
