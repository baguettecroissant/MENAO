// Préparation d'un appel de la secrétaire dédiée de l'artisan, commune à l'appel d'essai depuis le
// site (voice-session, ADR 0232) et aux vrais appels reçus sur un numéro de la secrétaire
// (voice-assistant, « assistant-request », F-274, ADR 0470) : mêmes variables de l'appel, même voix
// choisie, même jeton signé qui dit pour quel artisan les outils agissent.
// Aucune donnée personnelle dans les journaux.
import { parseAiAgents } from "../../../packages/core/src/ai-agents.ts";
import { secretaryAssistantOverrides } from "../../../packages/core/src/secretary-voice.ts";
import {
  secretaryHoursText,
  signVoiceSession,
} from "../../../packages/core/src/voice-assistant.ts";

/** Contexte rendu par `voice_secretary_context` (et par `voice_secretary_resolve`). */
export type SecretaryCallContext = {
  entreprise?: string;
  metiers?: string;
  zone?: string;
  horaires?: unknown;
  consignes?: string | null;
  rendez_vous?: boolean;
  voix?: string;
  droits?: unknown;
};

/**
 * Droits de la formule et surcharges Vapi de l'appel (`variableValues` et `voice`). `appelant` :
 * numéro de l'appelant tel que la secrétaire le relit, vide pour l'appel d'essai ou un numéro
 * masqué.
 */
export async function secretaryCallSetup(
  secret: string,
  artisanId: string,
  context: SecretaryCallContext,
  options: { minutes: number; appelant?: string },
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
  });
  return { rights, overrides };
}
