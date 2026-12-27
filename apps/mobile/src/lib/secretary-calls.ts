import {
  callAppointmentState,
  callMissed,
  callReason,
  callRequestPath,
  callRequestText,
  smsHref,
  type SecretaryCallOutcome,
  type SecretaryCallRow,
} from "@menao/core";
import type { FicheTone } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { env } from "./env";
import { formatAgo, formatDayLabel, formatTime } from "./format";

/**
 * Appels de la secrétaire dans l'application (F-276, ADR 0472), comme sur le site : couleur de
 * l'étiquette, quand, et le SMS « Créer la demande ».
 */

export const OUTCOME_TONES: Record<SecretaryCallOutcome, FicheTone> = {
  urgent: "danger",
  rendez_vous: "primary",
  message: "neutral",
  demarchage: "warning",
  manque: "danger",
  sans_suite: "neutral",
};

/** « il y a 12 min » la première heure, puis « Aujourd'hui · 09:40 », « Hier · 18:05 »… */
export function callWhen(iso: string, now: Date = new Date()): string {
  if (now.getTime() - new Date(iso).getTime() < 3_600_000) return formatAgo(iso, now);
  return `${formatDayLabel(iso, now)} · ${formatTime(iso)}`;
}

/** Résumé d'un appel ; non pris : la raison, et combien de fois ce numéro a essayé (F-423). */
export function callText(call: SecretaryCallRow): string {
  const t = fr.proSecretaryCalls;
  const missed = callMissed(call);
  if (missed)
    return [t.missed[missed.reason], t.missed.times(missed.times)].filter(Boolean).join(" ");
  const reason = callReason(call);
  return call.summary ?? (reason ? `« ${reason} »` : t.noSummary);
}

/** Rendez-vous de l'appel, tel qu'il est maintenant dans l'agenda : posé, déplacé ou retiré. */
export function callAppointmentText(call: SecretaryCallRow): string | null {
  const appointment = callAppointmentState(call);
  if (!appointment) return null;
  const when = `${formatDayLabel(appointment.at)} · ${formatTime(appointment.at)}`;
  return appointment.state === "pose"
    ? when
    : fr.proSecretaryCalls.appointment[appointment.state](when);
}

/**
 * « Créer la demande » : aucune création de demande par l'artisan n'existe ; le SMS (envoyé par
 * l'artisan depuis son téléphone) donne au client le lien de sa demande directe déjà décrite, qu'il
 * vérifie et envoie lui-même. Null sans numéro, sans description ou en exemple.
 */
export function callRequestSms(
  call: SecretaryCallRow,
  artisanId: string,
  company: string,
): string | null {
  const description = callRequestText({
    summary: call.summary,
    reason: callReason(call),
    city: call.city,
  });
  if (!call.caller_phone || !description || !artisanId) return null;
  const url = `${new URL(env.siteUrl).origin}${callRequestPath(artisanId, company, description)}`;
  return smsHref(call.caller_phone, fr.proSecretaryCalls.requestSms(company, url));
}
