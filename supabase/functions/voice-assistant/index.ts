// Edge Function voice-assistant (F-75, ADR 0225) : serveur des outils de la secrétaire vocale
// « Manon », appelé par Vapi pendant et après les appels (jamais par le navigateur).
// - Authentification : secret partagé dans l'en-tête X-Vapi-Secret (identifiant « Bearer Token »
//   de Vapi, sans préfixe), comparé en temps constant à VAPI_SERVER_SECRET.
// - « tool-calls » : envoyer le lien d'inscription par e-mail, envoyer l'état du dossier à
//   l'adresse du compte (rien n'est dit au téléphone : l'appelant n'est pas identifié), enregistrer
//   une demande de rappel (ticket rappel_pro), proposer puis réserver un créneau avec le conseiller
//   du secteur (ADR 0226), préparer la demande de travaux d'un particulier (ADR 0227 : session
//   anonyme, analyse par analyze-need, lien à usage unique envoyé par e-mail ; rien ne part chez
//   les artisans avant que le particulier envoie lui-même), envoyer l'état des demandes d'un
//   particulier à l'adresse de son compte (ADR 0229). Après une demande de rappel, Manon dit
//   quand l'équipe rappelle, d'après ses horaires d'accueil (ADR 0230). Secrétaire dédiée d'un
//   artisan (ADR 0232) : créneaux libres de son agenda, rendez-vous, message ; l'artisan vient du
//   jeton signé passé dans les variables de l'appel, jamais des arguments. Devis en conversation
//   (ADR 0234) : prix habituels de l'artisan, lignes proposées gardées en brouillon pour le
//   chantier du jeton. Minutes comptées à la fin de l'appel. Réponse toujours en HTTP 200.
// - « assistant-request » (F-274, ADR 0470) : vrai appel arrivé sur un numéro de la secrétaire,
//   renvoyé depuis la ligne de l'artisan. L'artisan est retrouvé par le numéro d'origine du renvoi
//   (`call.transport.forwardedFrom`), sinon par le numéro appelé s'il lui est dédié ; réponse :
//   l'assistante « Secrétaire artisan » avec les mêmes variables, la même voix et le même jeton que
//   l'appel d'essai, plus le numéro de l'appelant à relire. Sinon une phrase courte, puis Vapi
//   raccroche. Les outils de la secrétaire gardent le numéro qui appelle quand le client le
//   confirme (lu dans le message authentifié de Vapi, jamais dans les arguments).
// - Lot 4 (F-277, ADR 0473) : urgence (`secretaire_urgence` enregistre le message urgent et
//   prépare le transfert ; l'outil natif `transferCall` de Vapi demande ensuite la destination par
//   « transfer-destination-request » : transfert « warm » vers l'artisan, la secrétaire reprend le
//   client s'il ne décroche pas) ; anti-boucle (l'appel revenu par le renvoi de l'artisan pendant
//   le transfert n'est pas pris) ; SMS d'urgence à l'artisan si le transfert est impossible ou
//   n'aboutit pas ; SMS de confirmation au client après un message ou un rendez-vous (Brevo,
//   NotificationProvider, un par appel) ; démarchage écarté (`secretaire_demarchage`, minutes non
//   décomptées).
// - F-425 (ADR 0593) : le client est reconnu par le numéro qui appelle (`voice_secretary_caller` :
//   prénom, chantier, prochain passage, rendez-vous pris au téléphone), cherche un créneau avec ses
//   mots (`souhait`), et déplace ou annule lui-même son rendez-vous (`secretaire_deplacer`,
//   `secretaire_annuler`), retrouvé par ce même numéro, jamais par un argument du modèle.
// - « end-of-call-report » : durée de l'appel dans ai_runs. Pour la secrétaire (F-276, ADR 0472),
//   la fiche de l'appel : conversation écrite (jamais l'audio), résumé, issue et détails, lus dans
//   l'analyse de Vapi ou résumés par Claude, même sans message (`call-report.ts`) ; issue du
//   transfert d'urgence (F-277).
// Aucune donnée personnelle dans les journaux.
import {
  VAT_EXEMPT_BP,
  VAT_RATES_BP,
  normalizeVoiceLines,
  quoteTotals,
  rawVoiceLinesFrom,
} from "../../../packages/core/src/quote.ts";
import {
  SECRETARY_PHONE_SESSION_MINUTES,
  calledNumberFromVapi,
  callerPhoneFromVapi,
  callerPhoneSpoken,
  forwardedFromVapi,
  isInboundPhoneCall,
  secretaryLineMessage,
  vapiPhoneNumberId,
  type SecretaryLineFailure,
} from "../../../packages/core/src/secretary-line.ts";
import {
  SECRETARY_NO_VISIT_RESULT,
  secretaryChangedResult,
  secretarySlots,
  secretarySlotsResult,
  spokenWish,
} from "../../../packages/core/src/secretary-client.ts";
import { SECRETARY_CHECK_INBOUND_MESSAGE } from "../../../packages/core/src/secretary-forwarding.ts";
import {
  SECRETARY_TRANSFER_FALLBACK,
  SECRETARY_NO_BOOKING_RESULT,
  SECRETARY_TRANSFER_LOOP_MESSAGE,
  isFrenchMobile,
  secretaryCallerSms,
  secretaryPlace,
  secretarySavedResult,
  secretaryTransferBrief,
  secretaryUrgentResult,
  secretaryUrgentSms,
} from "../../../packages/core/src/secretary-rules.ts";
import {
  COMMERCIAL_SLOT_HORIZON_DAYS,
  isCommercialSlot,
  nextCommercialSlots,
  parisSlotLabel,
  parisSlotSpoken,
  parseSlotCode,
  parseVoiceToolCalls,
  quoteTotalsSpoken,
  receptionCallbackSpoken,
  sameSecret,
  slotCode,
  spokenEmail,
  dictatedPhone,
  spokenPhoneToE164,
  usualPriceSpoken,
  verifyVoiceQuoteSession,
  verifyVoiceSession,
  voiceCallSeconds,
  voicePreparedRequestPath,
  voiceText,
  voiceWorkDescription,
  workRequestQueuedResult,
  type ReceptionStatus,
  type VoiceToolCall,
} from "../../../packages/core/src/voice-assistant.ts";
import { openingLabel, parseRequestsOpening } from "../../../packages/core/src/launch.ts";
import { isDeliverableAddress } from "../../../packages/emails/src/address.ts";
import {
  renderVoiceAppointment,
  renderVoiceDossier,
  renderVoiceRequestsStatus,
  renderVoiceSignupLink,
  renderVoiceWorkRequest,
} from "../../../packages/emails/src/render.tsx";
import { createClient } from "@supabase/supabase-js";
import { geocodeCommune } from "../_shared/geocoding.ts";
import { logAiRuns, sha256 } from "../_shared/ai.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { notificationProvider, smsProvider } from "../_shared/notifications.ts";
import { secretaryCallSetup, type SecretaryCallContext } from "../_shared/secretary.ts";
import { recordSecretaryCall } from "./call-report.ts";

type Admin = ReturnType<typeof adminClient>;
type ToolResult = { toolCallId: string; result?: string; error?: string };

/** Au plus 3 e-mails par adresse et par jour, 100 par heure en tout. */
const EMAILS_PER_ADDRESS_PER_DAY = 3;
const EMAILS_PER_HOUR = 100;

function siteUrl(): string {
  return (env("SITE_URLS").split(",")[0] ?? "").trim().replace(/\/$/, "") || "https://menao.fr";
}

async function allowed(admin: Admin, key: string, max: number, seconds: number): Promise<boolean> {
  const { data } = await admin.rpc("consume_rate_limit", {
    p_key: key,
    p_max: max,
    p_window_seconds: seconds,
  });
  return data === true;
}

/** Limites d'envoi pour une adresse ; l'adresse n'est jamais stockée en clair. */
async function canEmail(admin: Admin, email: string): Promise<boolean> {
  const hash = (await sha256(email)).slice(0, 32);
  return (
    (await allowed(admin, `voice-assistant:email:${hash}`, EMAILS_PER_ADDRESS_PER_DAY, 86_400)) &&
    (await allowed(admin, "voice-assistant:emails", EMAILS_PER_HOUR, 3600))
  );
}

async function sendSignupLink(admin: Admin, call: VoiceToolCall): Promise<ToolResult> {
  const email = spokenEmail(call.args.email);
  if (!email || !isDeliverableAddress(email)) {
    return {
      toolCallId: call.id,
      error: "Adresse e-mail invalide : redemande-la lettre par lettre, puis relis-la.",
    };
  }
  const provider = notificationProvider();
  if (!provider)
    return { toolCallId: call.id, error: "Envoi d'e-mail indisponible pour le moment." };
  if (!(await canEmail(admin, email))) {
    return {
      toolCallId: call.id,
      result: "Un e-mail a déjà été envoyé à cette adresse aujourd'hui.",
    };
  }
  const message = renderVoiceSignupLink(voiceText(call.args.prenom, 60), siteUrl());
  const sent = await provider.sendEmail({
    to: email,
    ...message,
    // Un seul envoi par appel d'outil, même si Vapi rejoue la requête.
    idempotencyKey: `voice-signup-${call.id}`,
  });
  if (!sent.ok) {
    console.error("voice-assistant : lien d'inscription non envoyé", sent.error);
    return { toolCallId: call.id, error: "L'e-mail n'a pas pu partir. Propose un rappel." };
  }
  return {
    toolCallId: call.id,
    result:
      "E-mail envoyé. Dis-lui qu'il le trouvera dans sa boîte de réception dans quelques minutes, et dans les indésirables s'il ne le voit pas.",
  };
}

async function sendDossier(admin: Admin, call: VoiceToolCall): Promise<ToolResult> {
  // Même réponse que le compte existe ou non : rien n'est révélé à l'appelant.
  const neutral = {
    toolCallId: call.id,
    result:
      "Si cette adresse correspond à un compte MENAO, l'état du dossier vient d'y être envoyé par e-mail. Ne dis rien d'autre sur le dossier.",
  };
  const email = spokenEmail(call.args.email);
  if (!email) {
    return {
      toolCallId: call.id,
      error: "Adresse e-mail invalide : redemande-la lettre par lettre.",
    };
  }
  const provider = notificationProvider();
  if (!provider)
    return { toolCallId: call.id, error: "Envoi d'e-mail indisponible pour le moment." };
  if (!(await canEmail(admin, email))) return neutral;
  const { data, error } = await admin.rpc("voice_dossier_for_email", { p_email: email });
  if (error) {
    console.error("voice-assistant : dossier illisible", error.code);
    return {
      toolCallId: call.id,
      error: "Le dossier est momentanément inaccessible. Propose un rappel.",
    };
  }
  if (!data || typeof data !== "object") return neutral;
  const d = data as {
    prenom?: string | null;
    statut?: string;
    manque_inscription?: unknown;
    manque_activation?: unknown;
  };
  const steps = (value: unknown) =>
    Array.isArray(value) ? value.filter((s): s is string => typeof s === "string") : [];
  const message = renderVoiceDossier(
    {
      firstName: d.prenom ?? null,
      status: d.statut ?? "",
      signupMissing: steps(d.manque_inscription),
      activationMissing: steps(d.manque_activation),
    },
    siteUrl(),
  );
  const sent = await provider.sendEmail({
    to: email,
    ...message,
    idempotencyKey: `voice-dossier-${call.id}`,
  });
  if (!sent.ok) console.error("voice-assistant : état du dossier non envoyé", sent.error);
  return neutral;
}

/**
 * « Où en est ma demande ? » (ADR 0229) : même réponse que l'adresse ait un compte ou non ; l'état
 * part seulement vers l'adresse du compte (ou vers celle d'une demande préparée au téléphone).
 */
async function sendRequestsStatus(admin: Admin, call: VoiceToolCall): Promise<ToolResult> {
  const neutral = {
    toolCallId: call.id,
    result:
      "Si cette adresse correspond à un compte MENAO, l'état de ses demandes vient d'y être envoyé par e-mail. Ne dis rien d'autre sur ses demandes.",
  };
  const email = spokenEmail(call.args.email);
  if (!email) {
    return {
      toolCallId: call.id,
      error: "Adresse e-mail invalide : redemande-la lettre par lettre.",
    };
  }
  const provider = notificationProvider();
  if (!provider)
    return { toolCallId: call.id, error: "Envoi d'e-mail indisponible pour le moment." };
  if (!(await canEmail(admin, email))) return neutral;
  const { data, error } = await admin.rpc("voice_requests_for_email", { p_email: email });
  if (error) {
    console.error("voice-assistant : demandes illisibles", error.code);
    return {
      toolCallId: call.id,
      error: "Les demandes sont momentanément inaccessibles. Propose de réessayer plus tard.",
    };
  }
  if (!data || typeof data !== "object") return neutral;
  const d = data as {
    prenom?: string | null;
    compte?: boolean;
    demandes_a_verifier?: number;
    projets?: {
      resume?: string | null;
      metier?: string | null;
      commune?: string | null;
      envoye_le?: string;
      artisans?: { nom?: string | null; statut?: string }[];
    }[];
  };
  const message = renderVoiceRequestsStatus(
    {
      firstName: d.prenom ?? null,
      account: d.compte === true,
      pendingPrepared: typeof d.demandes_a_verifier === "number" ? d.demandes_a_verifier : 0,
      projects: (Array.isArray(d.projets) ? d.projets : []).map((p) => ({
        summary: p.resume ?? null,
        trade: p.metier ?? null,
        city: p.commune ?? null,
        sentAt: p.envoye_le ?? new Date().toISOString(),
        artisans: (Array.isArray(p.artisans) ? p.artisans : []).map((a) => ({
          name: a.nom ?? null,
          status: a.statut ?? "",
        })),
      })),
    },
    siteUrl(),
  );
  const sent = await provider.sendEmail({
    to: email,
    ...message,
    idempotencyKey: `voice-demandes-${call.id}`,
  });
  if (!sent.ok) console.error("voice-assistant : état des demandes non envoyé", sent.error);
  return neutral;
}

/** Quand l'équipe rappelle, d'après ses horaires d'accueil (ADR 0230). */
async function callbackWhen(admin: Admin): Promise<string> {
  const { data, error } = await admin.rpc("reception_status");
  if (error || !data || typeof data !== "object") return "L'équipe rappelle dès que possible.";
  const d = data as Partial<ReceptionStatus>;
  return receptionCallbackSpoken(
    {
      ouvert: d.ouvert === true,
      ferme_a: typeof d.ferme_a === "string" ? d.ferme_a : null,
      prochaine_ouverture: typeof d.prochaine_ouverture === "string" ? d.prochaine_ouverture : null,
    },
    new Date(),
  );
}

async function requestCallback(admin: Admin, call: VoiceToolCall): Promise<ToolResult> {
  const phone = spokenPhoneToE164(call.args.telephone);
  const email = spokenEmail(call.args.email);
  const firstName = voiceText(call.args.prenom, 60);
  const reason = voiceText(call.args.motif, 300);
  if (!phone)
    return { toolCallId: call.id, error: "Numéro invalide : redemande les dix chiffres." };
  if (!email)
    return {
      toolCallId: call.id,
      error: "Adresse e-mail invalide : redemande-la lettre par lettre.",
    };
  if (!firstName || !reason) {
    return { toolCallId: call.id, error: "Il manque le prénom ou le motif du rappel." };
  }
  const { error } = await admin.rpc("voice_request_callback", {
    p_first_name: firstName,
    p_phone: phone,
    p_email: email,
    p_reason: reason,
    p_moment: voiceText(call.args.moment, 100) ?? undefined,
    p_trade: voiceText(call.args.metier, 80) ?? undefined,
    p_city: voiceText(call.args.commune, 100) ?? undefined,
  });
  if (error?.code === "22023" && /déjà enregistrée/.test(error.message)) {
    return {
      toolCallId: call.id,
      result: "Une demande de rappel est déjà enregistrée pour ce numéro.",
    };
  }
  if (error) {
    console.error("voice-assistant : rappel non enregistré", error.code);
    return {
      toolCallId: call.id,
      error:
        "La demande n'a pas pu être enregistrée. Propose d'écrire à l'équipe depuis la page contact du site.",
    };
  }
  return {
    toolCallId: call.id,
    result: `Demande de rappel enregistrée. ${await callbackWhen(admin)} Au moment indiqué si possible. Dis-le simplement, sans promettre d'heure précise.`,
  };
}

type Advisor = { id: string; firstName: string; city: string; postcode: string };

/** Conseiller du secteur d'une commune dictée (code postal par la Base Adresse Nationale). */
async function advisorFor(
  admin: Admin,
  commune: string | null,
): Promise<Advisor | "inconnue" | null> {
  if (!commune) return "inconnue";
  const found = await geocodeCommune(commune, null);
  if (!found?.postcode) return "inconnue";
  const { data, error } = await admin.rpc("voice_commercial_for_postcode", {
    p_postcode: found.postcode,
  });
  if (error) throw new Error(`secteur ${error.code}`);
  const row = (data as { commercial_id: string; prenom: string }[] | null)?.[0];
  return row
    ? { id: row.commercial_id, firstName: row.prenom, city: found.nom, postcode: found.postcode }
    : null;
}

async function busyTimes(admin: Admin, advisorId: string, now: Date): Promise<Date[]> {
  const { data, error } = await admin.rpc("voice_commercial_busy", {
    p_commercial_id: advisorId,
    p_from: now.toISOString(),
    p_to: new Date(now.getTime() + (COMMERCIAL_SLOT_HORIZON_DAYS + 1) * 86_400_000).toISOString(),
  });
  if (error) throw new Error(`agenda ${error.code}`);
  return ((data as string[] | null) ?? []).map((iso) => new Date(iso));
}

const NO_ADVISOR =
  "Aucun conseiller ne couvre encore cette commune. Propose une demande de rappel par l'équipe (outil demander_rappel).";
const UNKNOWN_CITY =
  "Commune introuvable : redemande le nom de la commune, et le code postal si besoin.";

async function proposeSlots(admin: Admin, call: VoiceToolCall): Promise<ToolResult> {
  const advisor = await advisorFor(admin, voiceText(call.args.commune, 100));
  if (advisor === "inconnue") return { toolCallId: call.id, error: UNKNOWN_CITY };
  if (!advisor) return { toolCallId: call.id, result: NO_ADVISOR };
  const now = new Date();
  const slots = nextCommercialSlots(now, await busyTimes(admin, advisor.id, now));
  if (slots.length === 0) {
    return {
      toolCallId: call.id,
      result: `${advisor.firstName} n'a pas de créneau libre ces deux prochaines semaines. Propose une demande de rappel (outil demander_rappel).`,
    };
  }
  return {
    toolCallId: call.id,
    result: `Conseiller du secteur de ${advisor.city} : ${advisor.firstName}. Créneaux libres (heure de Paris), à proposer un par un : ${slots
      .map((at) => `${parisSlotSpoken(at)} (code ${slotCode(at)})`)
      .join(" ; ")}. Pour réserver, appelle reserver_creneau avec le code exact du créneau choisi.`,
  };
}

const displayPhone = (e164: string) =>
  e164.replace(/^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, "0$1 $2 $3 $4 $5");

async function bookSlot(admin: Admin, call: VoiceToolCall): Promise<ToolResult> {
  const at = parseSlotCode(call.args.creneau);
  const kind = call.args.type === "visite" ? "visite" : "appel";
  const phone = spokenPhoneToE164(call.args.telephone);
  const email = spokenEmail(call.args.email);
  const firstName = voiceText(call.args.prenom, 60);
  const reason = voiceText(call.args.motif, 300) ?? "Inscription accompagnée";
  const address = voiceText(call.args.adresse, 200);
  if (!at || !isCommercialSlot(at)) {
    return {
      toolCallId: call.id,
      error: "Créneau inconnu : rappelle proposer_creneaux et utilise un code donné.",
    };
  }
  if (!phone)
    return { toolCallId: call.id, error: "Numéro invalide : redemande les dix chiffres." };
  if (!email || !isDeliverableAddress(email)) {
    return {
      toolCallId: call.id,
      error: "Adresse e-mail invalide : redemande-la lettre par lettre.",
    };
  }
  if (!firstName) return { toolCallId: call.id, error: "Il manque le prénom." };
  if (kind === "visite" && !address) {
    return {
      toolCallId: call.id,
      error: "Pour une visite, demande l'adresse de l'entreprise (numéro et rue).",
    };
  }
  const advisor = await advisorFor(admin, voiceText(call.args.commune, 100));
  if (advisor === "inconnue") return { toolCallId: call.id, error: UNKNOWN_CITY };
  if (!advisor) return { toolCallId: call.id, result: NO_ADVISOR };

  const { error } = await admin.rpc("voice_book_commercial_appointment", {
    p_commercial_id: advisor.id,
    p_starts_at: at.toISOString(),
    p_kind: kind,
    p_first_name: firstName,
    p_phone: phone,
    p_email: email,
    p_city: advisor.city,
    p_reason: reason,
    p_postcode: advisor.postcode,
    p_address: address ?? undefined,
    p_trade: voiceText(call.args.metier, 80) ?? undefined,
  });
  if (error) {
    if (error.code === "23505" || /déjà pris/.test(error.message)) {
      return {
        toolCallId: call.id,
        error: /Rendez-vous déjà pris/.test(error.message)
          ? "Un rendez-vous est déjà pris pour ce numéro : inutile d'en prendre un autre."
          : "Ce créneau vient d'être pris : rappelle proposer_creneaux pour en proposer d'autres.",
      };
    }
    if (error.code === "22023") {
      return {
        toolCallId: call.id,
        error: `Réservation refusée (${error.message}). Propose un autre créneau ou un rappel.`,
      };
    }
    console.error("voice-assistant : rendez-vous non enregistré", error.code);
    return {
      toolCallId: call.id,
      error: "La réservation a échoué. Propose une demande de rappel.",
    };
  }

  const when = parisSlotLabel(at);
  const provider = notificationProvider();
  if (provider && (await canEmail(admin, email))) {
    const message = renderVoiceAppointment(
      {
        firstName,
        advisor: advisor.firstName,
        when,
        kind,
        phone: kind === "appel" ? displayPhone(phone) : null,
        address: kind === "visite" ? `${address}, ${advisor.city}` : null,
      },
      siteUrl(),
    );
    const sent = await provider.sendEmail({
      to: email,
      ...message,
      idempotencyKey: `voice-rdv-${call.id}`,
    });
    if (!sent.ok) console.error("voice-assistant : confirmation non envoyée", sent.error);
  }
  return {
    toolCallId: call.id,
    result: `Rendez-vous réservé avec ${advisor.firstName} le ${parisSlotSpoken(at)} (${kind === "visite" ? "visite" : "appel"}). Une confirmation part par e-mail. Résume-le à l'artisan.`,
  };
}

const WORK_REQUEST_FAILED =
  "La demande n'a pas pu être préparée. Propose au particulier de la faire sur le site menao.fr, en quelques minutes.";

type WorkRequestInput = {
  callId: string;
  description: string;
  email: string;
  firstName: string;
  phone: string;
  phoneVerified: boolean;
  open: boolean;
};

/**
 * Demande de travaux par téléphone (ADR 0227) : même chemin que le site. Une session anonyme
 * fait analyser le besoin (analyze-need crée le projet), valide les critères et compte les
 * artisans disponibles ; un jeton de transfert de 7 jours part par e-mail. Le particulier crée son
 * espace ou se connecte, vérifie et envoie lui-même.
 * Lot 117 (ADR 0501) : avant l'ouverture des demandes (`requests_opening`), le projet est noté
 * (`voice_keep_for_opening`) et l'e-mail part le jour J (fonction notify) ; aucun artisan n'est
 * compté ni annoncé. Numéro dicté identique au numéro qui appelle (`callerPhone`, lu dans le
 * message authentifié de Vapi) : numéro vérifié, sans code SMS au moment de l'envoi.
 * F-329 (ADR 0512) : après les contrôles rapides, Manon répond tout de suite ; l'analyse, le
 * projet et l'e-mail se font après la réponse, pour qu'un raccrochage ne fasse rien perdre. Le
 * temps de chaque étape est journalisé, sans donnée personnelle.
 */
async function prepareWorkRequest(
  admin: Admin,
  call: VoiceToolCall,
  callerPhone: string | null,
): Promise<ToolResult> {
  const { data: openingData } = await admin.rpc("requests_opening");
  // Base injoignable : valeur prudente (fermé, à la date annoncée).
  const opening = parseRequestsOpening(openingData);
  const description = voiceWorkDescription(call.args);
  const phone = spokenPhoneToE164(call.args.telephone);
  const email = spokenEmail(call.args.email);
  const firstName = voiceText(call.args.prenom, 60);
  if (!description) {
    return {
      toolCallId: call.id,
      error: "Il manque la description des travaux ou la commune : redemande-les.",
    };
  }
  if (!phone)
    return { toolCallId: call.id, error: "Numéro invalide : redemande les dix chiffres." };
  if (!email || !isDeliverableAddress(email)) {
    return {
      toolCallId: call.id,
      error: "Adresse e-mail invalide : redemande-la lettre par lettre, puis relis-la.",
    };
  }
  if (!firstName) return { toolCallId: call.id, error: "Il manque le prénom." };
  // Avant l'ouverture, aucun e-mail ne part pendant l'appel (celui du jour J part avec notify).
  if (opening.open && !notificationProvider()) {
    return { toolCallId: call.id, error: WORK_REQUEST_FAILED };
  }
  // Vapi peut rejouer une requête : une seule demande par appel d'outil.
  if (!(await allowed(admin, `voice-assistant:travaux:${call.id}`, 1, 86_400))) {
    return {
      toolCallId: call.id,
      result: opening.open
        ? "Cette demande est déjà en préparation : l'e-mail arrive dans quelques minutes."
        : "Ce projet est déjà noté pour l'ouverture des demandes.",
    };
  }
  if (opening.open && !(await canEmail(admin, email))) {
    return {
      toolCallId: call.id,
      result:
        "Plusieurs e-mails sont déjà partis vers cette adresse aujourd'hui : propose au particulier d'ouvrir le dernier reçu, ou de faire sa demande sur menao.fr.",
    };
  }

  afterResponse(
    finishWorkRequest(admin, {
      callId: call.id,
      description,
      email,
      firstName,
      phone,
      phoneVerified: phone === callerPhone,
      open: opening.open,
    }).catch((e) => {
      console.error("voice-assistant : demande interrompue", e instanceof Error ? e.name : "");
    }),
  );
  return {
    toolCallId: call.id,
    result: workRequestQueuedResult({
      open: opening.open,
      opening: openingLabel(opening.opensAt),
    }),
  };
}

/** Suite de la demande, après la réponse à Vapi : projet, critères, puis note ou e-mail. */
async function finishWorkRequest(admin: Admin, input: WorkRequestInput): Promise<void> {
  const started = Date.now();
  const steps: string[] = [];
  let last = started;
  const lap = (name: string) => {
    const now = Date.now();
    steps.push(`${name} ${now - last} ms`);
    last = now;
  };
  const done = (outcome: string) => {
    console.log(
      `voice-assistant : demande ${outcome} en ${Date.now() - started} ms (${steps.join(", ")})`,
    );
  };

  const url = env("SUPABASE_URL");
  const anonKey = env("SUPABASE_ANON_KEY");
  const visitor = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: signIn, error: signInError } = await visitor.auth.signInAnonymously();
  lap("session");
  const accessToken = signIn.session?.access_token;
  if (signInError || !accessToken) {
    console.error("voice-assistant : session anonyme impossible", signInError?.status ?? "");
    return done("abandonnée");
  }
  const analysis = await fetch(`${url}/functions/v1/analyze-need`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ description: input.description }),
  });
  const analysed = (await analysis.json().catch(() => null)) as {
    status?: string;
    projectId?: string;
  } | null;
  lap("analyse");
  const projectId = analysed?.status === "ok" ? analysed.projectId : undefined;
  if (!projectId) {
    console.error("voice-assistant : analyse du besoin en échec", analysis.status);
    return done("abandonnée");
  }

  // Critères validés (métier et commune reconnus) : artisans disponibles, comme sur le site.
  const owner = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const { error: criteriaError } = await owner.rpc("validate_project_criteria", {
    p_project_id: projectId,
  });
  lap("critères");

  // Demandes fermées : projet noté, e-mail le jour de l'ouverture, aucun artisan compté.
  if (!input.open) {
    const { error: keepError } = await admin.rpc("voice_keep_for_opening", {
      p_project_id: projectId,
      p_first_name: input.firstName,
      p_email: input.email,
      p_phone: input.phone,
      p_phone_verified: input.phoneVerified,
    });
    lap("note");
    if (keepError) {
      console.error("voice-assistant : projet non noté pour l'ouverture", keepError.code);
      return done("non notée");
    }
    return done("notée pour l'ouverture");
  }
  const provider = notificationProvider();
  if (!provider) return done("abandonnée");

  let available = 0;
  if (!criteriaError) {
    const { data: matches } = await owner.rpc("match_artisans", {
      p_project_id: projectId,
      p_limit: 3,
    });
    available = Array.isArray(matches) ? matches.length : 0;
    lap("artisans");
  }

  const { data: token, error } = await admin.rpc("voice_prepare_work_request", {
    p_project_id: projectId,
    p_first_name: input.firstName,
    p_email: input.email,
    p_phone: input.phone,
  });
  lap("jeton");
  if (error || typeof token !== "string") {
    console.error("voice-assistant : demande non préparée", error?.code ?? "");
    return done("non préparée");
  }
  // Numéro de l'appel (lot 117) : pas de code SMS à l'envoi de cette demande.
  if (input.phoneVerified) {
    const { error: verifiedError } = await admin
      .from("voice_work_requests")
      .update({ phone_verified: true })
      .eq("project_id", projectId);
    if (verifiedError) {
      console.error("voice-assistant : numéro vérifié non noté", verifiedError.code);
    }
  }

  const { data: project } = await admin
    .from("projects")
    .select("summary, ville_nom")
    .eq("id", projectId)
    .maybeSingle();
  const message = renderVoiceWorkRequest(
    {
      firstName: input.firstName,
      summary: (project?.summary as string | null | undefined) ?? null,
      city: (project?.ville_nom as string | null | undefined) ?? null,
      available,
      url: `${siteUrl()}${voicePreparedRequestPath(token)}`,
    },
    siteUrl(),
  );
  const sent = await provider.sendEmail({
    to: input.email,
    ...message,
    idempotencyKey: `voice-travaux-${input.callId}`,
  });
  lap("e-mail");
  if (!sent.ok) {
    console.error("voice-assistant : demande préparée non envoyée", sent.error);
    return done("non envoyée");
  }
  done("envoyée");
}

// ---------------------------------------------------------------------------
// Secrétaire dédiée de l'artisan (ADR 0232)
// ---------------------------------------------------------------------------

type VapiMessage = {
  call?: {
    id?: unknown;
    assistantOverrides?: { variableValues?: Record<string, unknown> };
  };
  assistant?: { variableValues?: Record<string, unknown> };
};

/**
 * Artisan de l'appel, d'après le jeton signé des variables de l'appel (voice-session, ou
 * assistant-request pour un vrai appel). Vrai appel sans jeton lisible : l'artisan est retrouvé
 * comme à la prise de l'appel, d'après le message de Vapi (authentifié par le secret du serveur).
 */
async function secretaryArtisan(admin: Admin, message: unknown): Promise<string | null> {
  const m = (message ?? {}) as VapiMessage;
  const token =
    m.call?.assistantOverrides?.variableValues?.jeton ?? m.assistant?.variableValues?.jeton;
  const fromToken = await verifyVoiceSession(env("VAPI_SERVER_SECRET"), token, new Date());
  if (fromToken || !isInboundPhoneCall(message)) return fromToken;
  const resolved = await resolvePhoneCall(admin, message);
  return resolved?.statut === "ok" && resolved.artisan_id ? resolved.artisan_id : null;
}

// ---------------------------------------------------------------------------
// Vrais appels sur un numéro de la secrétaire (F-274, ADR 0470)
// ---------------------------------------------------------------------------

type PhoneCallResolution = {
  statut: SecretaryLineFailure | "ok" | "verification" | "transfert_retour";
  artisan_id?: string;
  via?: string;
  contexte?: SecretaryCallContext;
};

const RESOLUTION_STATUSES = [
  "ok",
  "numero_inconnu",
  "non_attribue",
  "non_inclus",
  "pause",
  "verification",
  "transfert_retour",
];

/**
 * Artisan d'un vrai appel : numéro MENAO appelé et numéro d'origine du renvoi, lus dans le message
 * de Vapi, puis une seule requête (`voice_secretary_resolve`). Null si la base ne répond pas.
 */
async function resolvePhoneCall(
  admin: Admin,
  message: unknown,
): Promise<PhoneCallResolution | null> {
  let called = calledNumberFromVapi(message);
  const phoneNumberId = called ? null : vapiPhoneNumberId(message);
  if (phoneNumberId) {
    // Repli : numéro absent du message, retrouvé par son identifiant Vapi.
    const { data } = await admin
      .from("secretary_numbers")
      .select("e164")
      .eq("vapi_phone_number_id", phoneNumberId)
      .maybeSingle();
    called = data?.e164 ?? null;
  }
  if (!called) return { statut: "numero_inconnu" };
  const { data, error } = await admin.rpc("voice_secretary_resolve", {
    p_called: called,
    p_forwarded: forwardedFromVapi(message) ?? "",
    // Appelant : un numéro MENAO signale l'appel de vérification revenu par le renvoi (ADR 0471).
    p_caller: callerPhoneFromVapi(message) ?? "",
  });
  if (error || !data || typeof data !== "object") {
    console.error("voice-assistant : artisan de l'appel introuvable", error?.code ?? "");
    return null;
  }
  const resolved = data as PhoneCallResolution;
  return RESOLUTION_STATUSES.includes(resolved.statut) ? resolved : null;
}

/** Au plus `ms` millisecondes ; null au-delà (Vapi raccroche après 7,5 s sans réponse). */
async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Appel non pris (F-423) : la secrétaire est en pause, ou la formule ne la comprend plus alors que
 * la ligne est toujours renvoyée. Le numéro est gardé « à rappeler » dans l'espace de l'artisan,
 * qui est prévenu si son téléphone n'a pas sonné. Écrit après la réponse à Vapi.
 */
async function missedCall(
  admin: Admin,
  message: unknown,
  status: "pause" | "non_inclus",
  artisanId: string | undefined,
): Promise<void> {
  if (!artisanId) return;
  const { error } = await admin.rpc("voice_secretary_missed", {
    p_artisan_id: artisanId,
    p_call_id: callId(message) ?? `non-pris-${crypto.randomUUID()}`,
    p_caller: callerPhoneFromVapi(message) ?? "",
    p_status: status,
  });
  if (error) console.error("voice-assistant : appel non pris non gardé", error.code);
}

/**
 * « assistant-request » : Vapi demande quelle assistante prend un appel arrivé sur un numéro de la
 * secrétaire. Appel pris : l'assistante « Secrétaire artisan » avec les mêmes variables, la même
 * voix et le même jeton que l'appel d'essai, plus le numéro de l'appelant à relire. Sinon : une
 * phrase courte lue à l'appelant, puis Vapi raccroche (rien sur l'entreprise ni la raison).
 */
async function assistantRequest(admin: Admin, message: unknown) {
  const secret = env("VAPI_SERVER_SECRET");
  const assistantId = env("VAPI_SECRETARY_ASSISTANT_ID");
  if (!assistantId) {
    console.error("voice-assistant : assistante de la secrétaire non configurée");
    return { error: secretaryLineMessage("indisponible") };
  }
  const resolved = await withTimeout(resolvePhoneCall(admin, message), 5_000);
  if (!resolved) return { error: secretaryLineMessage("indisponible") };
  if (resolved.statut === "verification") {
    // Appel de vérification de « Brancher ma ligne » (F-275, ADR 0471) : la ligne est marquée
    // vérifiée par la base ; une phrase, puis Vapi raccroche.
    console.info("voice-assistant : vérification de ligne reçue");
    return { error: SECRETARY_CHECK_INBOUND_MESSAGE };
  }
  if (resolved.statut === "transfert_retour") {
    // Anti-boucle (F-277, ADR 0473) : l'artisan n'a pas décroché le transfert d'urgence et sa ligne
    // renvoie vers MENAO. Phrase de messagerie, puis Vapi raccroche : le transfert échoue et la
    // secrétaire reprend le client (plan de repli).
    console.info("voice-assistant : retour d'un transfert d'urgence");
    return { error: SECRETARY_TRANSFER_LOOP_MESSAGE };
  }
  if (resolved.statut !== "ok" || !resolved.artisan_id || !resolved.contexte) {
    console.info(
      "voice-assistant : appel non pris",
      resolved.statut === "ok" ? "contexte" : resolved.statut,
    );
    if (resolved.statut === "pause" || resolved.statut === "non_inclus") {
      afterResponse(missedCall(admin, message, resolved.statut, resolved.artisan_id));
    }
    return {
      error: secretaryLineMessage(resolved.statut === "ok" ? "indisponible" : resolved.statut),
    };
  }
  const caller = callerPhoneFromVapi(message);
  const { overrides } = await secretaryCallSetup(secret, resolved.artisan_id, resolved.contexte, {
    minutes: SECRETARY_PHONE_SESSION_MINUTES,
    appelant: callerPhoneSpoken(caller),
    phone: true,
    caller,
    // Reconnaître le client ne doit jamais retarder la réponse : au-delà, l'appel est pris sans.
    client: caller
      ? await withTimeout(knownCaller(admin, resolved.artisan_id, caller), 1_500).catch(() => null)
      : null,
  });
  console.info("voice-assistant : appel pris par la secrétaire", resolved.via ?? "");
  return {
    assistantId,
    assistantOverrides: { variableValues: overrides.variableValues, voice: overrides.voice },
  };
}

/** Ce que l'artisan sait de la personne, d'après le numéro qui appelle (F-425). */
async function knownCaller(admin: Admin, artisanId: string, caller: string): Promise<unknown> {
  const { data, error } = await admin.rpc("voice_secretary_caller", {
    p_artisan_id: artisanId,
    p_caller: caller,
  });
  if (error) {
    console.error("voice-assistant : appelant non reconnu", error.code);
    return null;
  }
  return data;
}

const callId = (message: unknown) => {
  const id = (message as VapiMessage | null)?.call?.id;
  return typeof id === "string" && id ? id.slice(0, 100) : null;
};

const NO_SESSION =
  "Session expirée : prends seulement un message en notant le nom, le numéro et le motif, puis dis qu'il sera transmis.";

type SecretaryContext = {
  entreprise?: string;
  rendez_vous?: boolean;
  duree_visite?: number;
  droits?: { secondes_restantes?: number };
  sms?: boolean;
  /** Ligne de l'artisan, celle que ses clients appellent. */
  ligne?: string | null;
  /** « En ce moment » (F-424), rappelé au client qui laisse un message. */
  en_ce_moment?: string | null;
};

async function secretaryContext(admin: Admin, artisanId: string): Promise<SecretaryContext | null> {
  const { data, error } = await admin.rpc("voice_secretary_context", { p_artisan_id: artisanId });
  if (error || !data || typeof data !== "object") return null;
  return data as SecretaryContext;
}

async function secretaryAgendaSlots(
  admin: Admin,
  call: VoiceToolCall,
  artisanId: string | null,
): Promise<ToolResult> {
  if (!artisanId) return { toolCallId: call.id, error: NO_SESSION };
  const context = await secretaryContext(admin, artisanId);
  if (!context) return { toolCallId: call.id, error: "Agenda indisponible : prends un message." };
  if (context.rendez_vous === false) {
    return {
      toolCallId: call.id,
      result: SECRETARY_NO_BOOKING_RESULT,
    };
  }
  if ((context.droits?.secondes_restantes ?? 0) <= 0) {
    return { toolCallId: call.id, result: SECRETARY_NO_BOOKING_RESULT };
  }
  const now = new Date();
  // F-425 : les mots du client (« jeudi matin »), jamais une date calculée par le modèle.
  const wish = spokenWish(call.args.souhait, now);
  const { data, error } = await admin.rpc("voice_secretary_agenda", {
    p_artisan_id: artisanId,
    p_from: now.toISOString(),
    p_to: new Date(now.getTime() + (wish ? 30 : 22) * 86_400_000).toISOString(),
  });
  if (error || !data || typeof data !== "object") {
    console.error("voice-assistant : agenda de l'artisan illisible", error?.code ?? "");
    return { toolCallId: call.id, error: "Agenda indisponible : prends un message." };
  }
  const agenda = data as {
    horaires?: { weekday: number; start: string; end: string }[];
    absences?: { startsOn: string; endsOn: string }[];
    occupe?: { debut: string; fin: string }[];
  };
  return {
    toolCallId: call.id,
    result: secretarySlotsResult(
      secretarySlots({
        hours: agenda.horaires ?? [],
        absences: agenda.absences ?? [],
        busy: (agenda.occupe ?? []).map((b) => ({
          start: new Date(b.debut),
          end: new Date(b.fin),
        })),
        now,
        durationMinutes: context.duree_visite ?? 60,
        wish,
      }),
    ),
  };
}

/**
 * Rendez-vous déplacé ou annulé par le client lui-même (F-425, ADR 0593) : retrouvé avec le numéro
 * qui appelle, lu dans le message authentifié de Vapi. Appel d'essai, numéro masqué ou rendez-vous
 * introuvable : la secrétaire prend un message. SMS de confirmation comme pour un rendez-vous pris.
 */
async function secretaryChange(
  admin: Admin,
  call: VoiceToolCall,
  artisanId: string | null,
  id: string | null,
  change: "deplace" | "annule",
  message: unknown,
): Promise<ToolResult> {
  if (!artisanId || !id) return { toolCallId: call.id, error: NO_SESSION };
  const caller = isInboundPhoneCall(message) ? callerPhoneFromVapi(message) : null;
  if (!caller) return { toolCallId: call.id, result: SECRETARY_NO_VISIT_RESULT };
  const at = change === "deplace" ? parseSlotCode(call.args.creneau) : null;
  if (change === "deplace" && !at) {
    return {
      toolCallId: call.id,
      error: "Créneau inconnu : rappelle secretaire_creneaux et utilise un code donné.",
    };
  }
  const { data, error } = at
    ? await admin.rpc("voice_secretary_move", {
        p_artisan_id: artisanId,
        p_call_id: id,
        p_caller: caller,
        p_starts_at: at.toISOString(),
      })
    : await admin.rpc("voice_secretary_cancel", {
        p_artisan_id: artisanId,
        p_call_id: id,
        p_caller: caller,
      });
  if (error?.code === "22023" && /Créneau/.test(error.message)) {
    return {
      toolCallId: call.id,
      error:
        "Ce créneau n'est plus libre : rappelle secretaire_creneaux pour en proposer d'autres. Le rendez-vous d'origine est toujours en place.",
    };
  }
  if (error) {
    console.error(`voice-assistant : rendez-vous non ${change}`, error.code);
    return {
      toolCallId: call.id,
      error: "Le changement a échoué : prends un message avec ce que souhaite la personne.",
    };
  }
  const done = (data ?? {}) as {
    statut?: string;
    rendez_vous?: string;
    lieu?: string | null;
  };
  if (done.statut === "ferme") return { toolCallId: call.id, result: SECRETARY_NO_BOOKING_RESULT };
  if (done.statut !== "ok" || !done.rendez_vous) {
    return { toolCallId: call.id, result: SECRETARY_NO_VISIT_RESULT };
  }
  const when = new Date(done.rendez_vous);
  const context = await secretaryContext(admin, artisanId);
  const callerSms =
    context?.sms !== false &&
    isFrenchMobile(caller) &&
    (await secretarySmsSent(admin, {
      artisanId,
      callId: id,
      recipient: "appelant",
      kind: "rendez_vous",
      to: caller,
      text: secretaryCallerSms({
        company: context?.entreprise ?? "",
        kind: change,
        at: when,
        place: done.lieu,
        phone: context?.ligne ?? calledNumberFromVapi(message),
      }),
    }));
  return {
    toolCallId: call.id,
    result: secretaryChangedResult({ change, at: when, callerSms }),
  };
}

/** Tâche terminée après la réponse (Supabase Edge Runtime) ; attendue ailleurs (tests). */
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;
function afterResponse(task: Promise<unknown>): void {
  if (typeof EdgeRuntime === "undefined") void task;
  else EdgeRuntime.waitUntil(task);
}

/** Attente de l'envoi d'un SMS avant de répondre à Vapi (F-279) : au-delà, il n'est pas annoncé. */
const SMS_WAIT_MS = 3_000;

/**
 * SMS de la secrétaire attendu avant la réponse à Vapi (F-279) : vrai seulement s'il est réservé en
 * base, que le fournisseur est configuré et que l'envoi est accepté. Plus long que `SMS_WAIT_MS` :
 * l'envoi se termine après la réponse, mais le SMS n'est pas annoncé au client.
 */
async function secretarySmsSent(
  admin: Admin,
  sms: Parameters<typeof sendSecretarySms>[1],
): Promise<boolean> {
  const task = sendSecretarySms(admin, sms).catch(() => {
    console.error(`voice-assistant : SMS de la secrétaire en échec (${sms.kind})`);
    return false;
  });
  afterResponse(task);
  return (await withTimeout(task, SMS_WAIT_MS)) === true;
}

/**
 * SMS de la secrétaire (F-277, ADR 0473) : réservé en base (un par appel et par destinataire,
 * réglage de l'artisan, plafond du mois), puis envoyé par Brevo (NotificationProvider, règle 14).
 * Jamais le numéro ni le texte dans les journaux.
 */
async function sendSecretarySms(
  admin: Admin,
  sms: {
    artisanId: string;
    callId: string;
    recipient: "appelant" | "artisan";
    kind: "message" | "rendez_vous" | "urgence";
    to: string;
    text: string;
  },
): Promise<boolean> {
  if (!isFrenchMobile(sms.to)) return false;
  const provider = smsProvider();
  if (!provider) return false;
  const { data: claimed, error } = await admin.rpc("voice_secretary_sms_claim", {
    p_artisan_id: sms.artisanId,
    p_call_id: sms.callId,
    p_recipient: sms.recipient,
    p_kind: sms.kind,
  });
  if (error || claimed !== true) {
    if (error) console.error("voice-assistant : SMS non réservé", error.code);
    return false;
  }
  const sent = await provider.sendSms({
    to: sms.to,
    text: sms.text,
    tag: `secretaire-${sms.kind}`,
  });
  await admin.rpc("voice_secretary_sms_done", {
    p_call_id: sms.callId,
    p_recipient: sms.recipient,
    p_sent: sent.ok,
  });
  if (!sent.ok) console.error("voice-assistant : SMS de la secrétaire non envoyé", sent.error);
  return sent.ok;
}

type SavedCall = {
  name: string;
  phone: string;
  city: string | null;
  address: string | null;
  reason: string;
  context: SecretaryContext | null;
  /** SMS de confirmation vraiment parti chez le client (F-279). */
  callerSms: boolean;
};

async function secretaryRecord(
  admin: Admin,
  call: VoiceToolCall,
  artisanId: string | null,
  id: string | null,
  kind: "message" | "rendez_vous",
  message: unknown,
): Promise<ToolResult> {
  return (await secretarySave(admin, call, artisanId, id, kind, message)).result;
}

/**
 * Message ou rendez-vous de la secrétaire. Vrai appel, réglage actif et portable français :
 * SMS de confirmation au client (une fois par appel), envoyé après la réponse à Vapi.
 */
async function secretarySave(
  admin: Admin,
  call: VoiceToolCall,
  artisanId: string | null,
  id: string | null,
  kind: "message" | "rendez_vous",
  message: unknown,
  options: { urgent?: boolean } = {},
): Promise<{ result: ToolResult; saved?: SavedCall }> {
  const fail = (error: string) => ({ result: { toolCallId: call.id, error } });
  const done = (result: string, saved: SavedCall) => ({
    result: { toolCallId: call.id, result },
    saved,
  });
  if (!artisanId || !id) return fail(NO_SESSION);
  // Vrai appel (F-274, ADR 0470) : le numéro qui appelle, lu dans le message authentifié de Vapi
  // (jamais dans les arguments), quand le client a confirmé y être rappelé.
  const phoneCall = isInboundPhoneCall(message);
  const keepCaller = call.args.numero_appelant === true;
  const captured = phoneCall ? callerPhoneFromVapi(message) : null;
  if (keepCaller && !captured) {
    return fail(
      "Le numéro qui appelle est masqué : demande le numéro chiffre par chiffre, puis rappelle l'outil avec telephone.",
    );
  }
  // Aucun numéro dicté (la personne raccroche) : celui qui appelle, plutôt qu'un message perdu.
  const phone =
    keepCaller || !voiceText(call.args.telephone, 200)
      ? captured
      : dictatedPhone(call.args.telephone, captured);
  const name = voiceText(call.args.nom, 80);
  const reason = voiceText(call.args.motif, 400);
  if (!phone) return fail("Numéro invalide : redemande les dix chiffres.");
  if (!name || !reason) return fail("Il manque le nom ou le motif.");
  const at = kind === "rendez_vous" ? parseSlotCode(call.args.creneau) : null;
  if (kind === "rendez_vous" && !at) {
    return fail("Créneau inconnu : rappelle secretaire_creneaux et utilise un code donné.");
  }
  const context = await secretaryContext(admin, artisanId);
  if (kind === "rendez_vous" && (context?.droits?.secondes_restantes ?? 0) <= 0) {
    return fail(SECRETARY_NO_BOOKING_RESULT);
  }
  const moment = voiceText(call.args.moment, 100);
  const city = voiceText(call.args.commune, 100);
  const address = voiceText(call.args.adresse, 200);
  const { error } = await admin.rpc("voice_secretary_record", {
    p_artisan_id: artisanId,
    p_call_id: id,
    p_kind: kind,
    p_caller_name: name,
    p_caller_phone: phone,
    p_reason: moment ? `${reason} (rappel souhaité : ${moment})` : reason,
    p_city: city ?? undefined,
    p_urgent: options.urgent === true || call.args.urgent === true,
    p_starts_at: at ? at.toISOString() : undefined,
    p_channel: phoneCall ? "telephone" : "essai",
    p_caller_phone_captured: keepCaller || phone === captured,
    p_address: address ?? undefined,
  });
  if (error) {
    if (error.code === "22023") {
      return fail(
        /Créneau déjà pris/.test(error.message)
          ? "Ce créneau vient d'être pris : rappelle secretaire_creneaux pour en proposer d'autres."
          : `${error.message} Prends un message à la place.`,
      );
    }
    console.error("voice-assistant : message de la secrétaire non enregistré", error.code);
    return fail("L'enregistrement a échoué. Excuse-toi et propose de rappeler.");
  }

  // SMS de confirmation au client (F-277) : vrai appel, réglage actif, portable français. Annoncé
  // seulement s'il est vraiment parti (F-279 : réservé, fournisseur configuré, envoi accepté).
  const callerSms =
    phoneCall &&
    context?.sms !== false &&
    isFrenchMobile(phone) &&
    (await secretarySmsSent(admin, {
      artisanId,
      callId: id,
      recipient: "appelant",
      kind,
      to: phone,
      text: secretaryCallerSms({
        company: context?.entreprise ?? "",
        kind,
        at,
        place: address ? secretaryPlace(address, city) : null,
        phone: context?.ligne ?? calledNumberFromVapi(message),
      }),
    }));
  const saved = { name, phone, city, address, reason, context, callerSms };
  return done(
    secretarySavedResult({
      kind,
      when: at ? parisSlotSpoken(at) : undefined,
      callerSms,
      notice: context?.en_ce_moment,
    }),
    saved,
  );
}

// ---------------------------------------------------------------------------
// Urgences, démarchage (F-277, ADR 0473)
// ---------------------------------------------------------------------------

/**
 * Urgence : message urgent enregistré (l'artisan est notifié), puis, pendant un vrai appel, le
 * transfert est préparé (vers le portable des urgences, sinon la ligne de l'artisan) et le modèle
 * appelle l'outil transferCall. Transfert impossible : SMS d'urgence immédiat à l'artisan.
 */
async function secretaryUrgent(
  admin: Admin,
  call: VoiceToolCall,
  artisanId: string | null,
  id: string | null,
  message: unknown,
): Promise<ToolResult> {
  const { result, saved } = await secretarySave(admin, call, artisanId, id, "message", message, {
    urgent: true,
  });
  if (!saved || !artisanId || !id) return result;
  if (!isInboundPhoneCall(message)) {
    return {
      toolCallId: call.id,
      result: secretaryUrgentResult({ artisanSms: false, callerSms: false }),
    };
  }
  const brief = secretaryTransferBrief({
    name: saved.name,
    city: saved.city,
    reason: saved.reason,
  });
  const smsText = secretaryUrgentSms({
    name: saved.name,
    city: secretaryPlace(saved.address, saved.city),
    reason: saved.reason,
    phone: saved.phone,
  });
  const { data, error } = await admin.rpc("voice_secretary_transfer_prepare", {
    p_artisan_id: artisanId,
    p_call_id: id,
    p_caller: callerPhoneFromVapi(message) ?? "",
    p_brief: brief,
    p_sms_text: smsText,
  });
  if (error) console.error("voice-assistant : transfert non préparé", error.code);
  const prepared = (data ?? {}) as { transfert?: string | null; sms?: string | null };
  if (prepared.transfert) {
    return {
      toolCallId: call.id,
      result:
        "Message urgent enregistré. Dis : « Je vous mets en relation avec lui tout de suite, ne quittez pas. », puis appelle aussitôt l'outil transferCall. S'il ne décroche pas, l'appel te revient : reprends le client et dis que l'artisan est prévenu.",
    };
  }
  // SMS d'urgence à l'artisan : « par SMS » seulement s'il est vraiment parti (F-279).
  const artisanSms = prepared.sms
    ? await secretarySmsSent(admin, {
        artisanId,
        callId: id,
        recipient: "artisan",
        kind: "urgence",
        to: prepared.sms,
        text: smsText,
      })
    : false;
  return {
    toolCallId: call.id,
    result: secretaryUrgentResult({ artisanSms, callerSms: saved.callerSms }),
  };
}

/**
 * « transfer-destination-request » : l'outil transferCall (sans destination fixe) demande où
 * transférer. Le transfert préparé par secretaire_urgence pendant cet appel : transfert « warm »
 * (le client patiente, l'artisan entend la phrase d'urgence avant d'être mis en relation), avec
 * le numéro MENAO comme numéro présenté (anti-boucle) ; s'il ne décroche pas, la secrétaire
 * reprend le client.
 */
async function transferDestination(admin: Admin, message: unknown) {
  const refused = {
    error:
      "Transfert impossible : dis que le message urgent est bien transmis et que l'artisan est prévenu.",
  };
  if (!isInboundPhoneCall(message)) return refused;
  const artisanId = await secretaryArtisan(admin, message);
  const id = callId(message);
  if (!artisanId || !id) return refused;
  const { data, error } = await admin.rpc("voice_secretary_transfer_launch", {
    p_artisan_id: artisanId,
    p_call_id: id,
  });
  const launched = (data ?? null) as { destination?: string; phrase?: string } | null;
  if (error || !launched?.destination) {
    if (error) console.error("voice-assistant : transfert non lancé", error.code);
    return refused;
  }
  const menao = calledNumberFromVapi(message);
  console.info("voice-assistant : transfert d'urgence lancé");
  return {
    destination: {
      type: "number",
      number: launched.destination,
      ...(menao ? { callerId: menao } : {}),
      message: "",
      transferPlan: {
        mode: "warm-transfer-experimental",
        message: launched.phrase ?? "",
        fallbackPlan: { message: SECRETARY_TRANSFER_FALLBACK, endCallEnabled: false },
      },
    },
  };
}

/** Démarchage écarté (réglage « Écarter le démarchage ») : ni message ni minute décomptée. */
async function secretarySpam(
  admin: Admin,
  call: VoiceToolCall,
  artisanId: string | null,
  id: string | null,
  channel: "telephone" | "essai",
): Promise<ToolResult> {
  if (!artisanId || !id) {
    return { toolCallId: call.id, result: "Remercie poliment et termine l'appel." };
  }
  const { data, error } = await admin.rpc("voice_secretary_screen", {
    p_artisan_id: artisanId,
    p_call_id: id,
    p_channel: channel,
  });
  if (error) console.error("voice-assistant : démarchage non enregistré", error.code);
  if (data !== true) {
    return {
      toolCallId: call.id,
      result:
        "L'artisan ne fait pas écarter le démarchage : écoute la demande et propose de prendre un message.",
    };
  }
  return {
    toolCallId: call.id,
    result:
      "Démarchage écarté. Dis en une phrase polie que l'entreprise n'est pas intéressée, sans prendre de message, puis termine l'appel.",
  };
}

/**
 * Fin d'un vrai appel avec une urgence : transfert abouti ou non. Non abouti (pas décroché, annulé
 * ou jamais lancé) : SMS d'urgence à l'artisan, une seule fois.
 */
async function finishUrgentTransfer(admin: Admin, message: unknown, id: string) {
  const m = (message ?? {}) as { endedReason?: unknown; call?: { endedReason?: unknown } };
  const ended = m.endedReason ?? m.call?.endedReason;
  const { data, error } = await admin.rpc("voice_secretary_transfer_finish", {
    p_call_id: id,
    p_connected: ended === "assistant-forwarded-call",
  });
  if (error) {
    console.error("voice-assistant : issue du transfert non enregistrée", error.code);
    return;
  }
  const finished = (data ?? null) as {
    statut?: string;
    artisan_id?: string;
    sms?: string | null;
    texte?: string;
  } | null;
  if (finished?.statut !== "echec" || !finished.artisan_id || !finished.sms || !finished.texte) {
    return;
  }
  await sendSecretarySms(admin, {
    artisanId: finished.artisan_id,
    callId: id,
    recipient: "artisan",
    kind: "urgence",
    to: finished.sms,
    text: finished.texte,
  });
}

// ---------------------------------------------------------------------------
// Devis dicté en conversation (ADR 0234)
// ---------------------------------------------------------------------------

/** Artisan et chantier de l'appel « devis », d'après le jeton signé (voice-session). */
async function quoteSession(message: unknown) {
  const m = (message ?? {}) as VapiMessage;
  const token =
    m.call?.assistantOverrides?.variableValues?.jeton ?? m.assistant?.variableValues?.jeton;
  return await verifyVoiceQuoteSession(env("VAPI_SERVER_SECRET"), token, new Date());
}

const NO_QUOTE_SESSION =
  "Session expirée : dis à l'artisan que les lignes déjà proposées sont dans son éditeur et qu'il peut relancer l'appel.";

async function quoteUsualPrices(
  admin: Admin,
  call: VoiceToolCall,
  session: { artisanId: string } | null,
): Promise<ToolResult> {
  if (!session) return { toolCallId: call.id, error: NO_QUOTE_SESSION };
  const query = voiceText(call.args.recherche, 100);
  if (!query) return { toolCallId: call.id, error: "Dis ce que tu cherches en quelques mots." };
  const { data, error } = await admin.rpc("voice_quote_usual_prices", {
    p_artisan_id: session.artisanId,
    p_query: query,
  });
  if (error) {
    console.error("voice-assistant : prix habituels illisibles", error.code);
    return { toolCallId: call.id, error: "Prix indisponibles : demande le prix à l'artisan." };
  }
  const prices = (data ?? []) as {
    designation: string;
    unit: string;
    unit_price_ht_cents: number;
  }[];
  if (prices.length === 0) {
    return {
      toolCallId: call.id,
      result: "Aucun prix habituel pour cela dans ses devis : demande-lui son prix.",
    };
  }
  return {
    toolCallId: call.id,
    result: `Prix de ses derniers devis, à lui proposer sans les imposer : ${prices
      .map((p) => usualPriceSpoken(p.designation, p.unit, p.unit_price_ht_cents))
      .join(" ; ")}.`,
  };
}

async function quotePropose(
  admin: Admin,
  call: VoiceToolCall,
  session: { artisanId: string; chantierId: string } | null,
  id: string | null,
): Promise<ToolResult> {
  if (!session || !id) return { toolCallId: call.id, error: NO_QUOTE_SESSION };
  const { data: artisan } = await admin
    .from("artisans")
    .select("assujetti_tva")
    .eq("id", session.artisanId)
    .maybeSingle();
  const assujettiTva = artisan?.assujetti_tva !== false;
  const lines = normalizeVoiceLines(rawVoiceLinesFrom(call.args.lignes), {
    assujettiTva,
    defaultVatBp: assujettiTva ? (VAT_RATES_BP.at(-1) ?? 2000) : VAT_EXEMPT_BP,
  });
  if (lines.length === 0) {
    return {
      toolCallId: call.id,
      error:
        "Aucune ligne utilisable : chaque ligne a besoin d'une désignation et d'une quantité positive. Renvoie toute la liste.",
    };
  }
  const { error } = await admin.rpc("voice_quote_save_draft", {
    p_artisan_id: session.artisanId,
    p_chantier_id: session.chantierId,
    p_call_id: id,
    p_lines: lines,
  });
  if (error) {
    if (error.code === "22023") {
      return { toolCallId: call.id, error: `${error.message} Dis-le à l'artisan.` };
    }
    console.error("voice-assistant : brouillon du devis non enregistré", error.code);
    return { toolCallId: call.id, error: "Enregistrement impossible : réessaie une fois." };
  }
  const missing = lines.filter((line) => line.unitPriceHtCents === 0).length;
  const skipped = rawVoiceLinesFrom(call.args.lignes).length - lines.length;
  return {
    toolCallId: call.id,
    result: [
      `${lines.length === 1 ? "Une ligne est" : `${lines.length} lignes sont`} dans l'éditeur.`,
      quoteTotalsSpoken(quoteTotals(lines)),
      missing
        ? `${missing === 1 ? "Une ligne n'a" : `${missing} lignes n'ont`} pas encore de prix : demande-les ou dis qu'elles seront à compléter.`
        : "",
      skipped > 0
        ? `${skipped} ligne(s) écartée(s) car incomplète(s) : vérifie avec l'artisan.`
        : "",
    ]
      .filter(Boolean)
      .join(" "),
  };
}

async function runTool(
  admin: Admin,
  call: VoiceToolCall,
  message: unknown = null,
): Promise<ToolResult> {
  try {
    if (call.name.startsWith("devis_")) {
      const session = await quoteSession(message);
      if (call.name === "devis_prix_habituels") return await quoteUsualPrices(admin, call, session);
      if (call.name === "devis_proposer") {
        return await quotePropose(admin, call, session, callId(message));
      }
    }
    if (call.name.startsWith("secretaire_")) {
      const artisanId = await secretaryArtisan(admin, message);
      if (call.name === "secretaire_creneaux") {
        return await secretaryAgendaSlots(admin, call, artisanId);
      }
      if (call.name === "secretaire_deplacer" || call.name === "secretaire_annuler") {
        const change = call.name === "secretaire_deplacer" ? "deplace" : "annule";
        return await secretaryChange(admin, call, artisanId, callId(message), change, message);
      }
      if (call.name === "secretaire_reserver") {
        const id = callId(message);
        return await secretaryRecord(admin, call, artisanId, id, "rendez_vous", message);
      }
      if (call.name === "secretaire_message") {
        return await secretaryRecord(admin, call, artisanId, callId(message), "message", message);
      }
      if (call.name === "secretaire_urgence") {
        return await secretaryUrgent(admin, call, artisanId, callId(message), message);
      }
      if (call.name === "secretaire_prevenir") {
        // Transfert d'urgence sans réponse (plan de repli) : SMS à l'artisan tout de suite.
        const id = callId(message);
        if (id) await finishUrgentTransfer(admin, null, id);
        return {
          toolCallId: call.id,
          result: "L'artisan est prévenu. Dis au client qu'il sera rappelé dès que possible.",
        };
      }
      if (call.name === "secretaire_demarchage") {
        const channel = isInboundPhoneCall(message) ? "telephone" : "essai";
        return await secretarySpam(admin, call, artisanId, callId(message), channel);
      }
    }
    if (call.name === "envoyer_lien_inscription") return await sendSignupLink(admin, call);
    if (call.name === "envoyer_etat_dossier") return await sendDossier(admin, call);
    if (call.name === "demander_rappel") return await requestCallback(admin, call);
    if (call.name === "proposer_creneaux") return await proposeSlots(admin, call);
    if (call.name === "reserver_creneau") return await bookSlot(admin, call);
    if (call.name === "preparer_demande_travaux") {
      return await prepareWorkRequest(admin, call, callerPhoneFromVapi(message));
    }
    if (call.name === "envoyer_etat_demandes") return await sendRequestsStatus(admin, call);
    return { toolCallId: call.id, error: "Outil inconnu." };
  } catch (error) {
    console.error(
      "voice-assistant : outil en échec",
      call.name,
      error instanceof Error ? error.name : "",
    );
    return { toolCallId: call.id, error: "Erreur momentanée. Propose un rappel." };
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = env("VAPI_SERVER_SECRET");
  if (!secret || !sameSecret(req.headers.get("x-vapi-secret") ?? "", secret)) {
    return json({ status: "forbidden" }, 401);
  }
  const body = (await req.json().catch(() => null)) as { message?: { type?: unknown } } | null;
  const message = body?.message;
  const admin = adminClient();

  if (message?.type === "assistant-request") {
    // Vrai appel sur un numéro de la secrétaire (F-274, ADR 0470) : réponse en moins de 7,5 s.
    return json(await assistantRequest(admin, message));
  }

  if (message?.type === "transfer-destination-request") {
    // Urgence passée à l'artisan (F-277, ADR 0473).
    return json(await transferDestination(admin, message));
  }

  if (message?.type === "tool-calls") {
    const calls = parseVoiceToolCalls(message);
    const results = await Promise.all(calls.map((call) => runTool(admin, call, message)));
    return json({ results });
  }

  if (message?.type === "end-of-call-report") {
    // Secrétaire dédiée (ADR 0232) ou devis en conversation (ADR 0234) : minutes de l'artisan,
    // une seule fois par appel.
    const quote = await quoteSession(message);
    const artisanId = quote?.artisanId ?? (await secretaryArtisan(admin, message));
    const id = callId(message);
    if (artisanId && id) {
      const { error } = await admin.rpc("voice_record_usage", {
        p_artisan_id: artisanId,
        p_call_id: id,
        p_seconds: Math.round(voiceCallSeconds(message) ?? 0),
        p_agent: quote ? "devis" : "secretaire",
      });
      if (error) console.error("voice-assistant : minutes non comptées", error.code);
    }
    // Urgence de l'appel (F-277) : transfert abouti, sinon SMS d'urgence à l'artisan.
    if (!quote && id && isInboundPhoneCall(message)) await finishUrgentTransfer(admin, message, id);
    if (!quote && artisanId && id) {
      // Fiche de l'appel (F-276, ADR 0472) : résumé, issue et conversation écrite, même sans message.
      const phoneCall = isInboundPhoneCall(message);
      await recordSecretaryCall(admin, {
        artisanId,
        callId: id,
        message,
        channel: phoneCall ? "telephone" : "essai",
        callerPhone: phoneCall ? callerPhoneFromVapi(message) : null,
        durationSeconds: voiceCallSeconds(message),
      });
    }
    const m = message as { call?: { assistant?: { model?: { model?: unknown } } } };
    const model = m.call?.assistant?.model?.model;
    await logAiRuns(admin, [
      {
        function_name: "voice-assistant",
        model: typeof model === "string" && model ? model.slice(0, 100) : "vapi",
        outcome: "ok",
        latency_ms: 0,
        audio_seconds: voiceCallSeconds(message),
      },
    ]);
  }
  // Autres événements : rien à répondre.
  return json({});
});
