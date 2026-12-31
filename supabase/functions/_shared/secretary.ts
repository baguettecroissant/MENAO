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
  SPEECH_PATH,
} from "../../../packages/core/src/secretary-voice.ts";
import {
  secretaryGreeting,
  secretaryGreetingNoted,
  secretaryGreetingWhenClosed,
  secretaryInstructions,
  secretaryNight,
  secretaryUrgentDestination,
  secretaryVisitRule,
  spokenCompanyName,
  spokenSymbols,
} from "../../../packages/core/src/secretary-rules.ts";
import { parseSecretaryCaller, todaySpoken } from "../../../packages/core/src/secretary-client.ts";
import { callerPhonePairs } from "../../../packages/core/src/secretary-line.ts";
import {
  artisanOpening,
  closedUntilSpoken,
  secretaryHoursText,
  signSpeechUrl,
  signVoiceSession,
} from "../../../packages/core/src/voice-assistant.ts";
import { env } from "./env.ts";

/** Contexte rendu par `voice_secretary_context` (et par `voice_secretary_resolve`). */
export type SecretaryCallContext = {
  entreprise?: string;
  metiers?: string;
  zone?: string;
  horaires?: unknown;
  absences?: unknown;
  consignes?: string | null;
  /** « En ce moment » (F-424), avec sa date de fin. */
  en_ce_moment?: string | null;
  en_ce_moment_jusqu_au?: string | null;
  rendez_vous?: boolean;
  voix?: string;
  droits?: unknown;
  /** Lot 4 (F-277) : réglages de la maquette validée. */
  accueil?: string | null;
  urgences?: boolean;
  /** F-423 : passer aussi les urgences la nuit (22 h à 7 h). */
  urgences_nuit?: boolean;
  numero_urgence?: string | null;
  ligne?: string | null;
  mode_renvoi?: "sans_reponse" | "toujours" | null;
  sms?: boolean;
  filtre?: boolean;
  annonce_ferme?: boolean;
  /** F-279 : nom de l'entreprise écrit comme il se prononce (voix seulement). */
  nom_prononce?: string | null;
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
 * jusqu'à lundi huit heures » ; ouvert, ou annonce coupée par l'artisan : « oui » et vide). F-279 :
 * fermé et annoncé, `accueil` contient déjà la phrase de fermeture.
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
    night: secretaryNight(now),
    atNight: context.urgences_nuit === true,
  });
  const opening = artisanOpening({
    hours: contextHours(context.horaires),
    absences: contextAbsences(context.absences),
    now,
  });
  const closed = context.annonce_ferme !== false && !opening.open;
  const closedText = closed ? closedUntilSpoken(opening.next, now) : "";
  return {
    // F-279 : nom dit par la voix (nom prononcé, sinon sans « & » ni signe lu de travers), et la
    // fermeture annoncée dès la première phrase plutôt que par le modèle.
    accueil: secretaryGreetingWhenClosed(
      // F-423 : « Notre échange est noté par écrit. », promis au contrat, dit à chaque appelant.
      secretaryGreetingNoted(
        secretaryGreeting(
          spokenSymbols(context.accueil),
          spokenCompanyName(context.entreprise, context.nom_prononce),
          secretaryVoice(context.voix).name,
        ),
      ),
      closedText,
    ),
    transfert: options.phone && destination ? "oui" : "non",
    sms: options.phone && context.sms !== false ? "oui" : "non",
    filtre: context.filtre === false ? "non" : "oui",
    ouvert: closed ? "non" : "oui",
    ouvert_texte: closedText,
  };
}

/**
 * Droits de la formule et surcharges Vapi de l'appel (`variableValues` et `voice`). `appelant` :
 * numéro de l'appelant tel que la secrétaire le relit, vide pour l'appel d'essai ou un numéro
 * masqué ; `caller` : ce numéro au format E.164 (vrai appel), pour savoir si une urgence peut lui
 * être passée, et relu en paires (`appelant_paires`, F-279) ; `phone` : vrai appel sur la ligne
 * (transfert et SMS possibles).
 *
 * F-279 : `entreprise` est le nom dit par la voix (`spokenCompanyName`) ; `rendez_vous` vaut « non »
 * aussi quand il ne reste plus de minutes (mode « message »), pour que la consigne n'ait qu'une
 * variable à lire avant de proposer des créneaux.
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
    /** Réponse de `voice_secretary_caller` (F-425) : ce que l'artisan sait de l'appelant. */
    client?: unknown;
    /** Moment de l'appel (ouvert ou fermé) : maintenant, sauf pour le banc d'essai (F-278). */
    now?: Date;
  },
) {
  const rights = parseAiAgents(context.droits);
  const expiresAt = Date.now() + options.minutes * 60_000;
  const session = await signVoiceSession(secret, artisanId, expiresAt);
  const hours = secretaryHoursText(context.horaires);
  const booking = context.rendez_vous !== false && !!hours && rights.remainingSeconds > 0;
  const variables = {
    jeton: session,
    entreprise: spokenCompanyName(context.entreprise, context.nom_prononce),
    metiers: context.metiers || "non précisés",
    zone: context.zone || "non précisée",
    horaires: hours || "non renseignés",
    consignes:
      secretaryInstructions({
        instructions: context.consignes,
        notice: context.en_ce_moment,
        until: context.en_ce_moment_jusqu_au,
      }) || "aucune",
    rendez_vous: booking ? "oui" : "non",
    regle_visite: secretaryVisitRule(booking),
    mode: rights.remainingSeconds > 0 ? "complet" : "message",
    appelant: options.appelant ?? "",
    appelant_paires: options.appelant ? callerPhonePairs(options.caller) : "",
    // F-425 : la personne reconnue par son numéro, et la date du jour en toutes lettres.
    client: parseSecretaryCaller(options.client).text,
    aujourdhui: todaySpoken(options.now ?? new Date()),
    ...secretaryRuleVariables(context, {
      phone: options.phone === true,
      caller: options.caller ?? null,
      now: options.now,
    }),
  };
  const overrides = secretaryAssistantOverrides(
    context.voix,
    variables,
    await speechUrl(secret, context.voix, expiresAt),
  );
  return { rights, overrides };
}

/** Adresse où Vapi demande la voix choisie, valable le temps de l'appel (F-494, ADR 0655). */
export const speechUrl = (secret: string, voice: unknown, expiresAt: number): Promise<string> =>
  signSpeechUrl(secret, env("SUPABASE_URL"), SPEECH_PATH, secretaryVoice(voice).key, expiresAt);
