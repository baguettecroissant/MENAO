import {
  balanceDeductionsCents,
  cancelReport,
  chantierPayments,
  parseChantierMoneySummary,
  isExampleId,
  journalSummary,
  journalTimeline,
  paymentProgress,
  scheduleStatus,
  trancheAmount,
  workDayRank,
  type ChantierPayments,
  type ScheduleTrancheStatus,
  type ArtisanCancelReason,
  type ChantierStatus,
  type JournalDay,
  type JournalSummary,
} from "@menao/core";
import type { Database } from "@menao/db";
import { parseArtisanChantierDetail, type ArtisanChantierDetail } from "@menao/validation";
import { fr } from "@/i18n/fr";
import {
  amendmentDocuments,
  invoiceAmendmentNumber,
  invoiceDocumentKind,
  type ChantierDocument,
} from "./chantiers";
import { loadQuoteDraftCard, type QuoteDraftCard } from "./quote-draft";
import { REVIEW_COLUMNS, toArtisanReview, type ArtisanReview } from "./pro-reviews";
import { supabase } from "./supabase";
import {
  exampleArtisanChantier,
  exampleArtisanFollowUp,
  exampleChantierList,
} from "./example-data";
import { examplesActive } from "./examples";
import { updateAuthorMap } from "./journal-authors";
// Liens signés gardés tant qu'ils sont valables (F-268) : une fiche relue garde ses photos.
import { signedUrlMap as signedUrls } from "./signed-urls";

type Tables = Database["public"]["Tables"];
export type ArtisanChantierRow =
  Database["public"]["Functions"]["artisan_chantiers"]["Returns"][number] & {
    /**
     * Vignette de la liste (lot 101), par lien signé : photo de la demande, sinon première photo
     * du suivi (F-268 : la même que la fiche, elle ne change plus à chaque photo ajoutée).
     */
    photoUrl?: string | null;
    /** Envoi du devis qui attend la signature (patron), comme sur le site. */
    sentAt?: string | null;
  };

/** Chantiers de l'artisan (F-18), comme sur le site (`artisan_chantiers`), avec leur vignette. */
export async function loadArtisanChantiers(): Promise<ArtisanChantierRow[] | null> {
  if (examplesActive()) return exampleChantierList();
  const [{ data, error }, { data: quotes }] = await Promise.all([
    supabase.rpc("artisan_chantiers"),
    supabase.rpc("artisan_quotes"),
  ]);
  if (error) return null;
  const rows = data ?? [];
  const sentAt = new Map(
    (quotes ?? []).flatMap((q) =>
      q.status === "envoye" && q.sent_at ? [[q.chantier_id, q.sent_at] as const] : [],
    ),
  );
  const [requestPhotos, photos] = await Promise.all([
    signedUrls(
      "project-photos",
      rows.map((r) => r.request_photo_path),
    ),
    signedUrls(
      "chantier-photos",
      rows.map((r) => (r.request_photo_path ? null : r.photo_path)),
    ),
  ]);
  return rows.map((r) => ({
    ...r,
    sentAt: sentAt.get(r.chantier_id) ?? null,
    photoUrl:
      (r.request_photo_path ? requestPhotos.get(r.request_photo_path) : null) ??
      (r.photo_path ? photos.get(r.photo_path) : null) ??
      null,
  }));
}

export type SentQuote = Pick<
  Tables["quotes"]["Row"],
  | "id"
  | "status"
  | "numero"
  | "total_ttc_cents"
  | "sent_at"
  | "valid_until"
  | "refusal_reason"
  | "client_message"
  | "signed_at"
>;
export type DepositPayment = Pick<Tables["payments"]["Row"], "status" | "amount_cents" | "paid_at">;

export type ArtisanChantier = {
  detail: ArtisanChantierDetail;
  photoUrls: string[];
  /** Dernière version envoyée du devis (F-21), puis son acompte et sa facture (F-31, F-35). */
  sentQuote: SentQuote | null;
  deposit: DepositPayment | null;
  depositInvoice: { id: string; numero: string } | null;
  /** Facture de l'acompte du démarrage (F-146), à part de celle de l'acompte (F-262). */
  startInvoice: { id: string; numero: string } | null;
  /** Brouillon de devis en cours (F-19). */
  hasDraft: boolean;
  /** Brouillon préparé par MENAO dès l'acceptation (F-235), tant que le rendez-vous est prévu. */
  draftCard?: QuoteDraftCard | null;
  /** Photos de la visite, visibles du client (F-270, ADR 0466). */
  visitPhotoUrls?: string[];
  /** Visite encore à venir : annulable après l'envoi du devis (F-270). */
  visitUpcoming?: boolean;
};

/**
 * Vue d'un rendez-vous ou d'un chantier de l'artisan (F-18), comme sur le site : demande d'origine,
 * rendez-vous et notes privées, dernier devis envoyé et acompte. artisan_chantier_detail ne
 * renvoie que ses chantiers.
 */
export async function loadArtisanChantier(chantierId: string): Promise<ArtisanChantier | null> {
  if (isExampleId(chantierId)) return exampleArtisanChantier(chantierId);
  const [{ data }, { data: sentQuote }, { data: draft }] = await Promise.all([
    supabase.rpc("artisan_chantier_detail", { p_chantier_id: chantierId }),
    supabase
      .from("quotes")
      .select(
        "id, status, numero, total_ttc_cents, sent_at, valid_until, refusal_reason, client_message, signed_at",
      )
      .eq("chantier_id", chantierId)
      .neq("status", "brouillon")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("quotes")
      .select("id")
      .eq("chantier_id", chantierId)
      .eq("status", "brouillon")
      .maybeSingle(),
  ]);
  const detail = parseArtisanChantierDetail(data);
  if (!detail) return null;
  const [signed, { data: deposit }, { data: invoices }, draftCard, { data: visitRows }] =
    await Promise.all([
      signedUrls("project-photos", detail.photos),
      sentQuote?.status === "signe"
        ? supabase
            .from("payments")
            .select("status, amount_cents, paid_at")
            .eq("quote_id", sentQuote.id)
            .eq("kind", "acompte")
            .in("status", ["en_attente", "en_cours", "paye"])
            .maybeSingle()
        : Promise.resolve({ data: null }),
      sentQuote?.status === "signe"
        ? supabase
            .from("invoices")
            .select("id, numero, kind")
            .eq("quote_id", sentQuote.id)
            .in("kind", ["acompte", "demarrage"])
        : Promise.resolve({ data: [] }),
      // Patron et chef d'équipe seulement (RLS) : rien pour les autres.
      detail.chantier.status === "rdv_planifie" && detail.origin !== "client"
        ? loadQuoteDraftCard(detail.id)
        : Promise.resolve(null),
      // Photos de la visite (F-270, ADR 0466).
      supabase
        .from("visit_photos")
        .select("storage_path")
        .eq("chantier_id", chantierId)
        .order("created_at"),
    ]);
  const visitPaths = (visitRows ?? []).map((r) => r.storage_path);
  const visitSigned = await signedUrls("chantier-photos", visitPaths);
  const invoiceOf = (kind: string) => {
    const found = (invoices ?? []).find((i) => i.kind === kind);
    return found ? { id: found.id, numero: found.numero } : null;
  };
  return {
    detail,
    photoUrls: detail.photos.flatMap((p) => {
      const url = signed.get(p);
      return url ? [url] : [];
    }),
    sentQuote: sentQuote ?? null,
    deposit: deposit ?? null,
    depositInvoice: invoiceOf("acompte"),
    startInvoice: invoiceOf("demarrage"),
    hasDraft: draft !== null,
    draftCard,
    visitPhotoUrls: visitPaths.flatMap((p) => {
      const url = visitSigned.get(p);
      return url ? [url] : [];
    }),
    visitUpcoming:
      detail.appointment?.status === "planifie" &&
      Date.parse(detail.appointment.starts_at) > Date.now(),
  };
}

/**
 * « Annuler la visite » (F-270, ADR 0466) : visite encore à venir alors que le devis est déjà
 * envoyé ; le client est prévenu.
 */
export async function cancelVisit(chantierId: string): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_cancel_visit", { p_chantier_id: chantierId });
  return error ? rpcError(error) : null;
}

/** Devis expiré (F-236) : nouvelle version avec les mêmes lignes, à renvoyer. */
export async function renewQuote(quoteId: string): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_renew_quote", { p_quote_id: quoteId });
  return error ? rpcError(error) : null;
}

/** Erreur de la base affichable telle quelle (règle métier, droit refusé), sinon générique. */
const rpcError = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

/** F-18 « Modifier le rendez-vous » : nouvelle date et heure d'arrivée (heure de Paris). */
export async function rescheduleAppointment(
  chantierId: string,
  date: string,
  time: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_reschedule_appointment", {
    p_chantier_id: chantierId,
    p_date: date,
    p_time: time,
  });
  return error ? rpcError(error) : null;
}

/** F-18 « Ajouter des notes » : notes privées de l'artisan. */
export async function saveAppointmentNotes(
  chantierId: string,
  notes: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_save_appointment_notes", {
    p_chantier_id: chantierId,
    p_notes: notes,
  });
  return error ? rpcError(error) : null;
}

/** F-18 « Annuler le chantier » : la demande est annulée, le particulier retrouve une place. */
export async function cancelArtisanChantier(
  chantierId: string,
  cause: ArtisanCancelReason,
  reason: string,
): Promise<string | null> {
  // Signalement (ADR 0145) : pour l'équipe seulement ; il annule la prime d'un partenaire en attente.
  const report = cancelReport(cause);
  const { error } = await supabase.rpc("artisan_cancel_chantier", {
    p_chantier_id: chantierId,
    p_reason: reason,
    ...(report ? { p_report: report } : {}),
  });
  return error ? rpcError(error) : null;
}

export type ArtisanFollowUp = {
  coverUrl: string | null;
  depositPaid: boolean;
  journal: JournalSummary;
  /** Fil chronologique du suivi, par jour, du plus récent au plus ancien (F-92). */
  timeline: JournalDay[];
  /** Lien signé (1 h) de chaque photo du journal, par chemin. */
  photoUrlByPath: Record<string, string>;
  /** Auteur des entrées d'un collègue ou d'un membre de l'équipe (ADR 0243). */
  journalAuthors: Record<string, string>;
  photoUrls: string[];
  documents: ChantierDocument[];
  /** Devis signé : total TTC et échéancier recalculé (règle 5), date de début prévue au devis. */
  quote: { totalTtcCents: number; startDate: string | null } | null;
  progress: { paidCents: number; remainingCents: number } | null;
  finishedAt: string | null;
  receivedAt: string | null;
  balancePaidAt: string | null;
  balanceCents: number | null;
  /** Échéancier du devis signé, tranche par tranche, reçue ou non (lot 101). */
  schedule?: ScheduleTrancheStatus[];
  /** Argent du chantier lu en base (chantier_money_summary, F-297) : avenants, situations. */
  money?: ChantierPayments | null;
  /** Paiement au démarrage prévu (F-146) : montant (0 : aucun) et date de paiement. */
  startCents?: number;
  startPaidAt?: string | null;
  reception: { reserves: string | null; liftSignaledAt: string | null } | null;
  /** Photos des réserves (client) et de leur levée (artisan), par lien signé (F-268). */
  receptionPhotos: { reserve: string[]; levee: string[] };
  /** « jour 1 sur 8 » : rang du jour de travaux posé dans l'agenda (F-454). */
  workDay?: { index: number; count: number } | null;
  /** Avis du client sur ce chantier (F-28), publié ou masqué par l'équipe. */
  review: ArtisanReview | null;
  openTicketId: string | null;
  /** Note de l'artisan sur son client, après la clôture (F-23). */
  clientRating: Pick<
    Tables["client_ratings"]["Row"],
    "welcome" | "clarity" | "payment" | "created_at"
  > | null;
  /** Moyenne des notes visible des artisans qui reçoivent une demande du client (paramètre). */
  ratingsVisible: boolean;
};

/**
 * Suivi du chantier côté artisan après l'acompte (F-22), comme sur le site : journal, documents,
 * échéancier, étapes de fin de chantier (fin déclarée, réception, réserves, solde), avis du
 * client et note de l'artisan sur son client (F-23).
 */
export async function loadArtisanFollowUp(
  chantierId: string,
  projectPhotos: readonly string[],
): Promise<ArtisanFollowUp> {
  if (isExampleId(chantierId)) return exampleArtisanFollowUp();
  // Auteur des entrées d'un membre de l'équipe (ADR 0243), lu en parallèle.
  const authorsRead = supabase.rpc("chantier_update_authors", { p_chantier_id: chantierId });
  const [
    { data: quote },
    { data: payments },
    { data: invoices },
    { data: updates },
    { data: finished },
    { data: reception },
    { data: received },
    { data: review },
    { data: openTicket },
    { data: clientRating },
    { data: ratingsVisible },
    { data: receptionPhotos },
    { data: workSlots },
    { data: moneySummary },
    { data: signedAmendments },
  ] = await Promise.all([
    supabase
      .from("quotes")
      .select(
        "id, status, numero, sent_at, signed_at, created_at, total_ttc_cents, start_date, payment_schedule",
      )
      .eq("chantier_id", chantierId)
      .neq("status", "brouillon")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("payments")
      .select("quote_id, kind, status, amount_cents, paid_at")
      .eq("chantier_id", chantierId),
    supabase
      .from("invoices")
      .select(
        "id, numero, kind, issued_on, total_ttc_cents, credited_invoice_id, amendment:quote_amendments(number)",
      )
      .eq("chantier_id", chantierId)
      .order("issued_on"),
    supabase
      .from("chantier_updates")
      .select("id, kind, message, storage_path, created_at")
      .eq("chantier_id", chantierId),
    supabase
      .from("chantier_events")
      .select("created_at")
      .eq("chantier_id", chantierId)
      .eq("event", "fin_declaree")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("receptions")
      .select("id, numero, status, reserves, signed_at, lift_signaled_at")
      .eq("chantier_id", chantierId)
      .maybeSingle(),
    supabase
      .from("chantier_events")
      .select("created_at")
      .eq("chantier_id", chantierId)
      .eq("to_status", "receptionne")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("reviews").select(REVIEW_COLUMNS).eq("chantier_id", chantierId).maybeSingle(),
    supabase
      .from("tickets")
      .select("id")
      .eq("chantier_id", chantierId)
      .eq("type", "litige")
      .neq("status", "resolu")
      .maybeSingle(),
    supabase
      .from("client_ratings")
      .select("welcome, clarity, payment, created_at")
      .eq("chantier_id", chantierId)
      .maybeSingle(),
    supabase.rpc("client_ratings_visible"),
    supabase
      .from("reception_photos")
      .select("phase, storage_path")
      .eq("chantier_id", chantierId)
      .order("created_at"),
    supabase.from("chantier_work_slots").select("starts_at").eq("chantier_id", chantierId),
    // Argent du chantier (F-297) : avenants, situations, reste au solde (app.quote_balance).
    // Réservé au patron et au chef d'équipe : sinon une erreur, ignorée.
    supabase.rpc("chantier_money_summary", { p_chantier_id: chantierId }),
    // Avenants signés : documents du dossier (lot 112 F1). Patron seulement (RLS) : le chef ne
    // lit que ses brouillons, l'ouvrier rien.
    supabase
      .from("quote_amendments")
      .select("id, number, signed_at")
      .eq("chantier_id", chantierId)
      .eq("status", "signe")
      .order("signed_at"),
  ]);
  const summary = parseChantierMoneySummary(moneySummary);
  const money = summary ? chantierPayments(summary) : null;
  const entries = (updates ?? []).map((u) => ({
    id: u.id,
    kind: u.kind,
    message: u.message,
    storagePath: u.storage_path,
    createdAt: u.created_at,
  }));
  const journal = journalSummary(entries);
  const [journalPhotos, cover, receptionUrls] = await Promise.all([
    signedUrls("chantier-photos", journal.photos),
    signedUrls("project-photos", projectPhotos.slice(0, 1)),
    signedUrls(
      "chantier-photos",
      (receptionPhotos ?? []).map((r) => r.storage_path),
    ),
  ]);
  const receptionOf = (phase: string) =>
    (receptionPhotos ?? []).flatMap((r) => {
      const url = r.phase === phase ? receptionUrls.get(r.storage_path) : undefined;
      return url ? [url] : [];
    });
  const signed = quote?.status === "signe" ? quote : null;
  const paid = signed
    ? paymentProgress(
        signed.total_ttc_cents,
        (payments ?? [])
          // Acompte d'un avenant (lot 112 F2) : hors de l'échéancier du devis.
          .filter((p) => p.quote_id === signed.id && p.kind !== "acompte_avenant")
          .map((p) => ({ status: p.status, amountCents: p.amount_cents })),
      )
    : null;
  // Reste au solde : lu en base (app.quote_balance, F-297), avenants compris ; à défaut,
  // situations et avoirs déduits, comme app.quote_balance (lot 111 C2b).
  const progress = paid
    ? {
        ...paid,
        remainingCents: money
          ? money.balanceCents
          : Math.max(
              0,
              paid.remainingCents -
                balanceDeductionsCents(
                  // Avoir de trop-perçu (lot 112 F2) : rendu au client, il ne réduit pas le solde.
                  (invoices ?? [])
                    .filter((i) => !(i.kind === "avoir" && i.amendment))
                    .map((i) => ({
                      id: i.id,
                      kind: i.kind,
                      totalTtcCents: i.total_ttc_cents,
                      creditedInvoiceId: i.credited_invoice_id,
                    })),
                ),
            ),
      }
    : null;
  const balance = (payments ?? []).find((p) => p.kind === "solde" && p.status === "paye") ?? null;
  return {
    coverUrl: projectPhotos[0] ? (cover.get(projectPhotos[0]) ?? null) : null,
    depositPaid: (payments ?? []).some((p) => p.kind === "acompte" && p.status === "paye"),
    journal,
    timeline: journalTimeline(entries),
    photoUrlByPath: Object.fromEntries(journalPhotos),
    journalAuthors: updateAuthorMap((await authorsRead).data),
    photoUrls: journal.photos.flatMap((p) => {
      const url = journalPhotos.get(p);
      return url ? [url] : [];
    }),
    documents: [
      ...(quote?.numero
        ? [
            {
              kind: "devis" as const,
              numero: quote.numero,
              date: quote.signed_at ?? quote.sent_at ?? quote.created_at,
              id: quote.id,
              signed: quote.status === "signe",
            },
          ]
        : []),
      ...amendmentDocuments(signedAmendments ?? []),
      ...(invoices ?? []).map((i) => ({
        kind: invoiceDocumentKind(i.kind),
        numero: i.numero,
        date: i.issued_on,
        id: i.id,
        signed: false,
        amendmentNumber: invoiceAmendmentNumber(i),
      })),
      ...(reception?.status === "signe" && reception.signed_at
        ? [
            {
              kind: "pv" as const,
              numero: reception.numero,
              date: reception.signed_at,
              id: reception.id,
              signed: true,
            },
          ]
        : []),
    ],
    quote: signed ? { totalTtcCents: signed.total_ttc_cents, startDate: signed.start_date } : null,
    progress,
    money,
    finishedAt: finished?.created_at ?? null,
    receivedAt: received?.created_at ?? null,
    balancePaidAt: balance?.paid_at ?? null,
    balanceCents: balance?.amount_cents ?? null,
    schedule: signed
      ? scheduleStatus(
          (signed.payment_schedule ?? []) as {
            trigger: string;
            percent?: number;
            amount_cents?: number;
          }[],
          (payments ?? [])
            .filter((p) => p.quote_id === signed.id)
            .map((p) => ({ kind: p.kind, status: p.status, paidAt: p.paid_at })),
        )
      : [],
    startCents: signed
      ? trancheAmount(
          (signed.payment_schedule ?? []) as { trigger: string; amount_cents: number }[],
          "demarrage",
        )
      : 0,
    startPaidAt:
      (payments ?? []).find((p) => p.kind === "demarrage" && p.status === "paye")?.paid_at ?? null,
    reception: reception
      ? { reserves: reception.reserves, liftSignaledAt: reception.lift_signaled_at }
      : null,
    receptionPhotos: { reserve: receptionOf("reserve"), levee: receptionOf("levee") },
    workDay: workDayRank(
      (workSlots ?? []).map((slot) => ({ startsAt: slot.starts_at })),
      new Date(),
    ),
    review: review ? toArtisanReview(review) : null,
    openTicketId: openTicket?.id ?? null,
    clientRating: clientRating ?? null,
    ratingsVisible: ratingsVisible === true,
  };
}

/** F-22 « Confirmer la date de démarrage » (ou la modifier tant que les travaux n'ont pas commencé). */
export async function confirmChantierStart(
  chantierId: string,
  date: string,
  time: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_confirm_start", {
    p_chantier_id: chantierId,
    p_date: date,
    p_time: time,
  });
  return error ? rpcError(error) : null;
}

/** F-22 « Ajouter un message » au journal du chantier, visible par le client. */
export async function addChantierMessage(
  chantierId: string,
  message: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_add_chantier_message", {
    p_chantier_id: chantierId,
    p_message: message,
  });
  return error ? rpcError(error) : null;
}

/** F-22 « Déclarer le chantier terminé » : le client est invité à réceptionner les travaux. */
export async function declareChantierFinished(chantierId: string): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_declare_finished", { p_chantier_id: chantierId });
  return error ? rpcError(error) : null;
}

/** F-26 « Signaler la levée des réserves » : le client est invité à confirmer la levée. */
export async function signalReservesLifted(
  chantierId: string,
  message: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_signal_reserves_lifted", {
    p_chantier_id: chantierId,
    p_message: message,
  });
  return error ? rpcError(error) : null;
}

/** Après l'acompte, la fiche devient la vue du chantier (F-22), comme sur le site. */
const FOLLOW_UP: readonly ChantierStatus[] = [
  "acompte_paye",
  "planifie",
  "en_cours",
  "travaux_termines",
  "reserves_a_lever",
  "receptionne",
  "cloture",
  "en_litige",
];

/** Clé de la fiche d'un chantier dans la mémoire des écrans. */
export const chantierScreenKey = (id: string) => `pro-chantier:${id}`;

/**
 * Fiche d'un chantier côté artisan : le chantier, et son suivi après l'acompte. Partagée par
 * l'écran et le chargement d'avance au toucher de la ligne (ADR 0193).
 */
export async function loadArtisanChantierScreen(
  id: string,
): Promise<{ chantier: ArtisanChantier; followUp: ArtisanFollowUp | null } | null> {
  const chantier = await loadArtisanChantier(id);
  if (!chantier) return null;
  const followUp = FOLLOW_UP.includes(chantier.detail.chantier.status)
    ? await loadArtisanFollowUp(id, chantier.detail.photos)
    : null;
  return { chantier, followUp };
}
