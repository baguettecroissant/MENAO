import type { RefusalReason, RequestReportReason } from "@menao/core";
import type { Database } from "@menao/db";
import { parseRequestDetail, requestReportSchema, type RequestDetail } from "@menao/validation";
import { Linking } from "react-native";
import { fr } from "@/i18n/fr";
import { loadClientReputation, type ClientReputation } from "./client-ratings";
import { formatLongDate } from "./dates";
import { OPEN_RANGE, requestSizeView, type RequestSizeView } from "./job-range";
import { loadMyJobRange } from "./my-company";
import { syncPhoneCalendar } from "./phone-calendar";
import { supabase } from "./supabase";
import { isExampleId } from "@menao/core";
import { EXAMPLE_RESPONSE_STATS, exampleInboxItems, exampleOpportunity } from "./example-data";
import { examplesActive } from "./examples";

type InboxRow = Database["public"]["Functions"]["artisan_inbox"]["Returns"][number];
export type InboxItem = InboxRow & { photoUrl: string | null };

/** Début souhaité d'une demande : date, « dès que possible » ou inconnu. */
export function requestStart(r: Pick<InboxRow, "date_mode" | "date_souhaitee">): string {
  const t = fr.proRequests;
  if (r.date_mode === "date" && r.date_souhaitee) {
    return t.startWish(formatLongDate(r.date_souhaitee));
  }
  return r.date_mode === "des_que_possible" ? t.startAsap : t.startUnknown;
}

/** Photos privées des projets (bucket project-photos), par liens signés d'une heure. */
async function signedPhotos(paths: readonly string[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const { data } = await supabase.storage.from("project-photos").createSignedUrls(unique, 3600);
  return new Map(
    (data ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])),
  );
}

/** Demandes reçues par l'artisan (F-16, F-17), comme sur le site (`artisan_inbox`). */
export async function loadInbox(): Promise<InboxItem[] | null> {
  if (examplesActive()) return exampleInboxItems();
  const { data, error } = await supabase.rpc("artisan_inbox");
  if (error) return null;
  const rows = data ?? [];
  const photos = await signedPhotos(rows.flatMap((r) => (r.photo_path ? [r.photo_path] : [])));
  return rows.map((r) => ({
    ...r,
    photoUrl: r.photo_path ? (photos.get(r.photo_path) ?? null) : null,
  }));
}

/** Temps de réponse moyen de l'artisan (minutes, null sans réponse) et nombre de réponses. */
export type ResponseStats = { minutes: number | null; responses: number };

/** Temps de réponse (`my_response_stats`), sur l'accueil et en tête de l'onglet Demandes. */
export async function loadResponseStats(): Promise<ResponseStats | null> {
  if (examplesActive()) return EXAMPLE_RESPONSE_STATS;
  const { data, error } = await supabase.rpc("my_response_stats");
  if (error) return null;
  return { minutes: data?.[0]?.minutes ?? null, responses: data?.[0]?.responses ?? 0 };
}

/** Partenaire du réseau de parrainage à recommander au client (ADR 0174). */
export type PartnerOption = {
  projectId: string;
  trade: string;
  sameProject: boolean;
  artisanId: string;
  name: string;
  recommended: boolean;
};

export type Opportunity = {
  detail: RequestDetail;
  photoUrls: string[];
  /** F-23 : moyenne des notes du client par les artisans, si l'équipe l'a rendue visible. */
  reputation: ClientReputation | null;
  /** « Recommander un partenaire » (ADR 0174), comme sur le site. */
  partners: PartnerOption[];
  /** Taille de la demande (F-334) : budget du client ou estimation ; null pour les anciennes. */
  size: RequestSizeView | null;
};

/**
 * Opportunité (F-17), comme sur le site : coordonnées et adresse exacte seulement une fois le
 * rendez-vous fixé (décision C, ADR 0014). artisan_request_detail ne renvoie que ses demandes.
 */
export async function loadOpportunity(requestId: string): Promise<Opportunity | null> {
  if (isExampleId(requestId)) return exampleOpportunity(requestId);
  const { data } = await supabase.rpc("artisan_request_detail", { p_request_id: requestId });
  const detail = parseRequestDetail(data);
  if (!detail) return null;
  const [photos, reputation, { data: partnerRows }, myRange] = await Promise.all([
    signedPhotos(detail.photos),
    loadClientReputation(requestId),
    supabase.rpc("partner_recommendation_options", { p_request_id: requestId }),
    loadMyJobRange(),
  ]);
  return {
    detail,
    photoUrls: detail.photos.flatMap((p) => {
      const url = photos.get(p);
      return url ? [url] : [];
    }),
    reputation,
    partners: (partnerRows ?? []).map((o) => ({
      projectId: o.project_id,
      trade: o.trade_label,
      sameProject: o.same_project,
      artisanId: o.artisan_id,
      name: o.display_name,
      recommended: o.recommended,
    })),
    // Champs de taille lus dans la réponse brute (le détail contrôlé ne les garde pas).
    size: requestSizeView(data, myRange ?? OPEN_RANGE),
  };
}

/** Erreur SQL : message des règles métier (code 22023), sinon message générique. */
const sqlError = (error: { code?: string; message: string }) =>
  error.code === "22023" ? error.message : fr.errors.generic;

/**
 * « Recommander un partenaire » (ADR 0174), comme sur le site : règles vérifiées en base, le
 * client est prévenu. Renvoie le message d'erreur à afficher, ou null.
 */
export async function recommendPartner(
  requestId: string,
  projectId: string,
  partnerId: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("recommend_partner", {
    p_request_id: requestId,
    p_project_id: projectId,
    p_partner_id: partnerId,
  });
  return error ? sqlError(error) : null;
}

/** F-17 « Refuser le chantier » : motif de la liste, précisé si « Autre ». */
export async function refuseRequest(
  requestId: string,
  reason: RefusalReason,
  detail: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_respond_request", {
    p_request_id: requestId,
    p_accept: false,
    p_reason: reason,
    p_detail: detail,
  });
  return error ? sqlError(error) : null;
}

/**
 * F-17 « Fixer un rendez-vous » : crée le chantier ; le client voit la date dans son espace et
 * reçoit les coordonnées de l'artisan. Date et heure de Paris (AAAA-MM-JJ, HH:MM).
 */
export async function fixAppointment(
  requestId: string,
  date: string,
  time: string,
): Promise<{ chantierId: string } | { error: string }> {
  const { data, error } = await supabase.rpc("artisan_fix_appointment", {
    p_request_id: requestId,
    p_date: date,
    p_time: time,
  });
  if (error || !data) return { error: error ? sqlError(error) : fr.errors.generic };
  // Rendez-vous écrit tout de suite dans le calendrier du téléphone (ADR 0203).
  void syncPhoneCalendar({ force: true });
  return { chantierId: data };
}

/**
 * Accepter en un toucher (ADR 0222), comme sur le site : 2 ou 3 créneaux proposés au client, qui
 * en choisit un ; la demande reste ouverte jusqu'au dernier créneau.
 */
export async function proposeSlots(
  requestId: string,
  slots: readonly string[],
): Promise<{ error: string } | null> {
  const { error } = await supabase.rpc("artisan_propose_slots", {
    p_request_id: requestId,
    p_slots: [...slots],
  });
  return error ? { error: sqlError(error) } : null;
}

/** Créneaux déjà proposés pour cette demande, en attente du choix du client. */
export async function loadProposedSlots(requestId: string): Promise<string[] | null> {
  const { data } = await supabase
    .from("appointment_proposals")
    .select("slots")
    .eq("request_id", requestId)
    .eq("status", "proposee")
    .maybeSingle();
  return data?.slots ?? null;
}

/**
 * « Ce chantier a besoin d'une expertise » (F-17, F-18), comme sur le site : signalement à l'équipe
 * MENAO, avec le corps de métier nécessaire (artisan_report_expertise).
 */
export async function reportExpertise(
  requestId: string,
  trade: string,
  message: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_report_expertise", {
    p_request_id: requestId,
    p_trade_code: trade,
    p_message: message,
  });
  return error ? sqlError(error) : null;
}

/** Signalement d'une demande et essais de contact tracés dans MENAO (lot 117, ADR 0501). */
export type RequestReportContext = Pick<RequestDetail, "id" | "status" | "signalement" | "essais">;

/** Ce qu'il faut pour signaler une demande (`artisan_request_detail`) ; null si elle est absente. */
export async function loadRequestReport(requestId: string): Promise<RequestReportContext | null> {
  const detail = isExampleId(requestId)
    ? (exampleOpportunity(requestId)?.detail ?? null)
    : parseRequestDetail(
        (await supabase.rpc("artisan_request_detail", { p_request_id: requestId })).data,
      );
  return detail
    ? {
        id: detail.id,
        status: detail.status,
        signalement: detail.signalement,
        essais: detail.essais,
      }
    : null;
}

/**
 * « Signaler cette demande » (lot 117, ADR 0501), comme sur le site : motif de la liste, précision
 * facultative ; l'équipe MENAO vérifie sous 48 heures. Règles vérifiées en base (« injoignable » :
 * 3 essais depuis MENAO sur 48 heures). Renvoie le message d'erreur à afficher, ou null.
 */
export async function reportRequest(
  requestId: string,
  reason: RequestReportReason,
  detail: string,
): Promise<string | null> {
  const parsed = requestReportSchema.safeParse({ reason, detail });
  if (!parsed.success) return fr.errors.generic;
  const { error } = await supabase.rpc("artisan_report_request", {
    p_request_id: requestId,
    p_reason: parsed.data.reason,
    ...(parsed.data.detail ? { p_detail: parsed.data.detail } : {}),
  });
  return error ? sqlError(error) : null;
}

/**
 * Appel du client lancé depuis une demande acceptée (ADR 0501) : tracé comme essai de contact,
 * sans attendre ni bloquer l'appel (erreurs ignorées), puis le numéro s'ouvre.
 */
export function callRequestClient(requestId: string, phone: string): void {
  if (!isExampleId(requestId)) {
    // Un appel à la base ne part qu'une fois `then` appelé.
    supabase.rpc("artisan_log_call", { p_request_id: requestId }).then(
      () => undefined,
      () => undefined,
    );
  }
  void Linking.openURL(`tel:${phone}`);
}

/** Clé de la fiche d'une demande dans la mémoire des écrans. */
export const opportunityScreenKey = (id: string) => `opportunite:${id}`;
