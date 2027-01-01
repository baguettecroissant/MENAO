import {
  HOURS_PRESETS,
  SECRETARY_CALL_COLUMNS,
  SECRETARY_TODO_OUTCOMES,
  exampleSecretary,
  exampleSecretaryCalls,
  isSecretaryTodoOutcome,
  parseAiAgents,
  parseSecretaryLine,
  parseSecretaryRelay,
  phoneToE164,
  secretaryGreetingToSave,
  secretaryVoice,
  voiceGauge,
  type ForwardMode,
  type HoursRange,
  type SecretaryCallRow,
  type SecretaryCallSheetRow,
  type SecretaryLine,
  type SecretaryVoiceKey,
  type VoiceGauge,
  type Weekday,
} from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { fr } from "@/i18n/fr";
import { examplesActive } from "./examples";
import { supabase } from "./supabase";
import { myArtisanKey, setAssistantKey } from "./team";

/**
 * Secrétaire dédiée dans l'application (F-171, ADR 0362), comme la rubrique du site (ADR 0244) :
 * appels à traiter, tous les appels et leur fiche (F-276, ADR 0472), réglages. Mêmes tables et
 * mêmes fonctions de la base ; les droits (patron et chef d'équipe) sont ceux de la base. Aucun
 * achat ici (règle 10).
 */

export type SecretarySettings = {
  displayName: string;
  canBook: boolean;
  visitMinutes: number;
  instructions: string;
  /** Voix choisie (F-273, ADR 0469). */
  voice: SecretaryVoiceKey;
  /** Lot 4 (F-277, ADR 0473) : première phrase (null : phrase par défaut). */
  greeting: string | null;
  transferUrgent: boolean;
  /** Portable des urgences tel que saisi ; vide : la ligne branchée. */
  urgentPhone: string;
  smsCaller: boolean;
  screenSpam: boolean;
  announceClosed: boolean;
  /** F-279 : nom écrit comme il se prononce, pour la voix seulement (vide : le nom affiché). */
  spokenName: string;
  /** Urgences transférées aussi la nuit (F-423) ; absent si la base ne le connaît pas encore. */
  transferNight?: boolean;
};

/** Consigne du jour (« En ce moment », F-424) ; null si la base ne la connaît pas encore. */
export type SecretaryNotice = { text: string | null; until: string | null } | null;

/** « +33612345678 » → « 06 12 34 56 78 » ; un autre format est laissé tel quel. */
const displayPhone = (e164: string) =>
  e164.replace(/^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, "0$1 $2 $3 $4 $5");

/** Appel de la liste (F-276, ADR 0472) : mêmes colonnes que sur le site. */
export type SecretaryCall = SecretaryCallRow;
export type SecretaryWeek = { appels: number; rendez_vous: number; demarchages: number };

export type Secretary =
  | { included: false }
  | {
      included: true;
      /** Nom annoncé au téléphone, sinon celui de l'entreprise. */
      name: string;
      company: string;
      /** Artisan : lien de la demande proposée au client (« Créer la demande »). */
      artisanId: string;
      gauge: VoiceGauge;
      settings: SecretarySettings;
      notice: SecretaryNotice;
      /** Horaires de rendez-vous : sans eux, elle n'en prend pas. */
      hours: HoursRange[];
      /** Métiers, pour les consignes à cocher. */
      trades: string[];
      /** Appels à traiter, puis tous les appels (F-276). */
      todo: SecretaryCall[];
      all: SecretaryCall[];
      /** Chiffres de la semaine (`my_secretary_week`). */
      week: SecretaryWeek;
      /** Ligne renvoyée (F-275, ADR 0471) ; null dans les exemples ou si illisible. */
      line: SecretaryLine | null;
    };

const isTodo = (c: SecretaryCall) => !c.done_at && isSecretaryTodoOutcome(c.outcome);

/** Secrétaire d'exemple (ADR 0364) : les mêmes appels fictifs que sur le site. */
function exampleSecretaryView(): Secretary {
  const example = exampleSecretary();
  const { calls, week } = exampleSecretaryCalls();
  return {
    included: true,
    name: fr.proSecretary.title,
    company: "",
    artisanId: "",
    gauge: example.gauge,
    settings: {
      displayName: "",
      canBook: example.settings.can_book,
      visitMinutes: example.settings.visit_minutes,
      instructions: example.settings.instructions ?? "",
      voice: example.settings.voice,
      greeting: null,
      transferUrgent: true,
      urgentPhone: "",
      smsCaller: true,
      screenSpam: true,
      announceClosed: true,
      spokenName: "",
    },
    notice: null,
    hours: [...HOURS_PRESETS.semaine],
    trades: ["plombier"],
    todo: calls.filter(isTodo),
    all: calls,
    week,
    line: null,
  };
}

export async function loadSecretary(): Promise<Secretary | null> {
  if (examplesActive()) return exampleSecretaryView();
  const { data: agentsData, error } = await supabase.rpc("my_ai_agents");
  if (error) return null;
  const agents = parseAiAgents(agentsData);
  if (!agents.agents.secretary) return { included: false };
  const artisanId = await myArtisanKey();
  const [settings, todo, all, hours, week, artisan, line, extras, trades] = await Promise.all([
    supabase
      .from("secretary_settings")
      .select(
        "display_name, can_book, visit_minutes, instructions, voice, greeting, transfer_urgent, urgent_phone, sms_caller, screen_spam, announce_closed, spoken_name",
      )
      .eq("artisan_id", artisanId)
      .maybeSingle(),
    supabase
      .from("secretary_calls")
      .select(SECRETARY_CALL_COLUMNS)
      .eq("artisan_id", artisanId)
      .is("done_at", null)
      .in("outcome", [...SECRETARY_TODO_OUTCOMES])
      .order("started_at", { ascending: false })
      .limit(100),
    supabase
      .from("secretary_calls")
      .select(SECRETARY_CALL_COLUMNS)
      .eq("artisan_id", artisanId)
      .order("started_at", { ascending: false })
      .limit(100),
    supabase
      .from("artisan_hours")
      .select("weekday, start_time, end_time")
      .eq("artisan_id", artisanId),
    supabase.rpc("my_secretary_week"),
    supabase
      .from("artisans")
      .select("nom_commercial, raison_sociale")
      .eq("id", artisanId)
      .maybeSingle(),
    supabase.rpc("my_secretary_line"),
    // Colonnes récentes (F-423, F-424), lues à part : l'écran marche aussi sans elles.
    supabase
      .from("secretary_settings")
      .select("transfer_night, notice, notice_until")
      .eq("artisan_id", artisanId)
      .maybeSingle(),
    supabase.from("artisan_trades").select("trade_code").eq("artisan_id", artisanId),
  ]);
  // Réglages illisibles : rien à montrer, sinon le prochain changement écraserait les vrais.
  if (settings.error || todo.error || all.error || hours.error) return null;
  const company = artisan.data?.nom_commercial ?? artisan.data?.raison_sociale ?? "";
  const displayName = settings.data?.display_name?.trim() ?? "";
  return {
    included: true,
    name: displayName || company || fr.proSecretary.title,
    company,
    artisanId,
    gauge: voiceGauge(agents),
    settings: {
      displayName,
      canBook: settings.data?.can_book ?? true,
      visitMinutes: settings.data?.visit_minutes ?? 60,
      instructions: settings.data?.instructions ?? "",
      voice: secretaryVoice(settings.data?.voice).key,
      greeting: settings.data?.greeting ?? null,
      transferUrgent: settings.data?.transfer_urgent ?? true,
      urgentPhone: settings.data?.urgent_phone ? displayPhone(settings.data.urgent_phone) : "",
      smsCaller: settings.data?.sms_caller ?? true,
      screenSpam: settings.data?.screen_spam ?? true,
      announceClosed: settings.data?.announce_closed ?? true,
      spokenName: settings.data?.spoken_name ?? "",
      transferNight: extras.error ? undefined : (extras.data?.transfer_night ?? false),
    },
    notice: extras.error
      ? null
      : { text: extras.data?.notice ?? null, until: extras.data?.notice_until ?? null },
    hours: hours.data.map((h) => ({
      weekday: h.weekday as Weekday,
      start: h.start_time.slice(0, 5),
      end: h.end_time.slice(0, 5),
    })),
    trades: (trades.data ?? []).map((row) => row.trade_code),
    todo: todo.data ?? [],
    all: all.data ?? [],
    week: week.data?.[0] ?? { appels: 0, rendez_vous: 0, demarchages: 0 },
    line: line.error ? null : parseSecretaryLine(line.data),
  };
}

/** Fiche d'un appel (écran pro-secretaire-appel) : l'appel, la voix, l'artisan et l'entreprise. */
export type SecretaryCallSheet = {
  call: SecretaryCallSheetRow;
  voice: SecretaryVoiceKey;
  artisanId: string;
  company: string;
  /** Transfert d'urgence et SMS de la secrétaire (F-277, ADR 0473). */
  relay: ReturnType<typeof parseSecretaryRelay>;
  /** Client reconnu à son numéro (F-509) ; null : inconnu, ou appel d'exemple. */
  person: CallPerson | null;
};

/** Qui appelle : sa fiche du carnet (patron seulement) et son dernier chantier. */
export type CallPerson = {
  clientId: string | null;
  /** Fiche mise au carnet par la secrétaire à la fin de cet appel. */
  added: boolean;
  chantierId: string | null;
  title: string | null;
};

/** Lu à part, l'erreur ignorée exprès : la fiche de l'appel s'affiche avec ou sans. */
async function callPerson(id: string, phone: string | null): Promise<CallPerson | null> {
  if (!phone) return null;
  const [people, link] = await Promise.all([
    supabase.rpc("my_secretary_callers", { p_phones: [phone] }),
    supabase.from("secretary_calls").select("created_client_id").eq("id", id).maybeSingle(),
  ]);
  const row = people.data?.[0];
  if (!row) return null;
  return {
    clientId: row.client_id,
    added: row.client_id !== null && link.data?.created_client_id === row.client_id,
    chantierId: row.chantier_id,
    title: row.title,
  };
}

/** « Retirer du carnet » : ce n'était pas un client (F-509). L'erreur à afficher, ou null. */
export async function removeCallClient(id: string): Promise<string | null> {
  const { error } = await supabase.rpc("secretary_remove_client", { p_call_id: id });
  return error ? (error.code === "22023" ? error.message : fr.errors.generic) : null;
}

/** Client créé à la main depuis un appel : l'appel s'en souvient. */
export async function attachCallClient(id: string, clientId: string): Promise<void> {
  await supabase.rpc("secretary_attach_call", { p_call_id: id, p_client_id: clientId });
}

export async function loadSecretaryCall(id: string): Promise<SecretaryCallSheet | null> {
  if (examplesActive()) {
    const call = exampleSecretaryCalls().calls.find((c) => c.id === id);
    return call
      ? {
          call,
          voice: exampleSecretary().settings.voice,
          artisanId: "",
          company: "",
          relay: parseSecretaryRelay(null),
          person: null,
        }
      : null;
  }
  const artisanId = await myArtisanKey();
  const [call, settings, artisan] = await Promise.all([
    supabase
      .from("secretary_calls")
      .select(`${SECRETARY_CALL_COLUMNS}, call_id, details, transcript`)
      .eq("id", id)
      .maybeSingle(),
    supabase.from("secretary_settings").select("voice").eq("artisan_id", artisanId).maybeSingle(),
    supabase
      .from("artisans")
      .select("nom_commercial, raison_sociale")
      .eq("id", artisanId)
      .maybeSingle(),
  ]);
  if (call.error || !call.data) return null;
  const [relay, person] = await Promise.all([
    supabase.rpc("secretary_call_relay", { p_call_id: call.data.call_id }),
    callPerson(id, call.data.caller_phone),
  ]);
  return {
    call: call.data as SecretaryCallSheetRow,
    relay: parseSecretaryRelay(relay.data),
    person,
    voice: secretaryVoice(settings.data?.voice).key,
    artisanId,
    company: artisan.data?.nom_commercial ?? artisan.data?.raison_sociale ?? "",
  };
}

/** Appels à traiter, pour « Mon profil » et l'accueil : nombre et urgents ; null hors formule. */
export async function loadSecretaryTodo(): Promise<{ count: number; urgent: number } | null> {
  if (examplesActive()) {
    const todo = exampleSecretaryCalls().calls.filter(isTodo);
    return { count: todo.length, urgent: todo.filter((c) => c.outcome === "urgent").length };
  }
  const { data: agentsData, error } = await supabase.rpc("my_ai_agents");
  if (error || !parseAiAgents(agentsData).agents.secretary) return null;
  const { data } = await supabase
    .from("secretary_calls")
    .select("outcome")
    .eq("artisan_id", await myArtisanKey())
    .is("done_at", null)
    .in("outcome", [...SECRETARY_TODO_OUTCOMES])
    .limit(100);
  const rows = data ?? [];
  return { count: rows.length, urgent: rows.filter((r) => r.outcome === "urgent").length };
}

/** Appel marqué traité (avec ses messages), ou remis à traiter. Vrai si c'est fait. */
export async function markSecretaryCall(id: string, done: boolean): Promise<boolean> {
  const { error } = await supabase.rpc("secretary_call_done", { p_id: id, p_done: done });
  return !error;
}

/** Réglages de la secrétaire. Renvoie le message d'erreur à afficher, ou null. */
export async function saveSecretarySettings(
  settings: SecretarySettings,
  company: string,
): Promise<string | null> {
  // Lot 4 (F-277, ADR 0473) : phrase par défaut non gardée (elle suit le nom et la voix) ;
  // portable des urgences relu en E.164, vide pour reprendre la ligne branchée.
  const urgentPhone = settings.urgentPhone.trim() ? phoneToE164(settings.urgentPhone) : "";
  if (urgentPhone === null) return fr.proSecretary.settings.urgentPhoneInvalid;
  const greeting = secretaryGreetingToSave(
    settings.greeting,
    settings.displayName.trim() || company,
    secretaryVoice(settings.voice).name,
  );
  const { error } = await supabase.rpc("save_secretary_settings", {
    p_display_name: settings.displayName.trim(),
    p_can_book: settings.canBook,
    p_visit_minutes: settings.visitMinutes,
    p_instructions: settings.instructions.trim(),
    p_voice: settings.voice,
    p_greeting: greeting ?? "",
    p_transfer_urgent: settings.transferUrgent,
    p_urgent_phone: urgentPhone,
    p_sms_caller: settings.smsCaller,
    p_screen_spam: settings.screenSpam,
    p_announce_closed: settings.announceClosed,
    p_spoken_name: settings.spokenName.trim(),
    ...(settings.transferNight === undefined ? {} : { p_transfer_night: settings.transferNight }),
  });
  if (!error) setAssistantKey(settings.voice);
  // 22023 : refus expliqué par la base.
  return error ? (error.code === "22023" ? error.message : fr.errors.generic) : null;
}

/** « En ce moment » (F-424) : une consigne qui s'arrête à sa date ; vide pour l'effacer. */
export async function saveSecretaryNotice(notice: string, until: string): Promise<string | null> {
  const { error } = await supabase.rpc("secretary_set_notice", {
    p_notice: notice,
    ...(until ? { p_until: until } : {}),
  });
  return error ? (error.code === "22023" ? error.message : fr.errors.generic) : null;
}

// ---------------------------------------------------------------------------
// « Brancher ma ligne » (F-275, ADR 0471), mêmes fonctions de la base que le site
// ---------------------------------------------------------------------------

const tl = fr.proSecretary.line;

/** Ligne renvoyée, numéro à composer, vérification et pause ; null si illisible. */
export async function loadSecretaryLine(): Promise<SecretaryLine | null> {
  const { data, error } = await supabase.rpc("my_secretary_line");
  return error ? null : parseSecretaryLine(data);
}

/** Pause de la secrétaire. Vrai si c'est fait. */
export async function setSecretaryPaused(paused: boolean): Promise<boolean> {
  const { error } = await supabase.rpc("secretary_set_paused", { p_paused: paused });
  return !error;
}

/** Branchement : le numéro MENAO à composer, ou le message d'erreur à afficher. */
export async function setupSecretaryLine(
  line: string,
  mode: ForwardMode,
): Promise<{ target: string } | { error: string }> {
  const e164 = phoneToE164(line);
  if (!e164) return { error: tl.lineInvalid };
  const { data, error } = await supabase.rpc("secretary_line_setup", {
    p_line: e164,
    p_mode: mode,
  });
  if (error || !data) {
    return { error: error?.code === "22023" ? error.message : fr.errors.generic };
  }
  return { target: data };
}

/** Débranchement, après le code d'annulation. Vrai si c'est fait. */
export async function disconnectSecretaryLine(): Promise<boolean> {
  const { error } = await supabase.rpc("secretary_line_disconnect");
  return !error;
}

/** Appel de vérification (Edge Function secretary-line-check) : heure du serveur, ou erreur. */
export async function startSecretaryLineCheck(): Promise<
  { startedAt: string } | { error: string }
> {
  const { data, error } = await supabase.functions.invoke<{ status: string; startedAt?: string }>(
    "secretary-line-check",
    { method: "POST" },
  );
  const payload =
    error instanceof FunctionsHttpError
      ? ((await error.context.json().catch(() => null)) as typeof data)
      : error
        ? null
        : data;
  if (payload?.status === "ok" && payload.startedAt) return { startedAt: payload.startedAt };
  if (payload?.status === "trop") return { error: tl.checkTooMany };
  if (payload?.status === "non_branchee") return { error: tl.checkNotConnected };
  return { error: tl.checkUnavailable };
}
