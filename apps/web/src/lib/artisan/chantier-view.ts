import "server-only";
import {
  chantierRights,
  onsitePaymentWaitUntil,
  parisToday,
  type ChantierRights,
  type ChantierStatus,
  type ChantierTeamMember,
  type TeamPosition,
} from "@menao/core";
import type { ComponentProps } from "react";
import type { ChantierAppointmentView } from "@/components/pro/chantier-appointment";
import type { FollowUpData } from "@/components/pro/chantier-follow-up";
import { appointmentAgenda, type AppointmentAgenda } from "@/lib/artisan/agenda";
import { getChantierDetail, getChantierTeam, type ChantierDetail } from "@/lib/artisan/chantiers";
import { signedUrlMap } from "@/lib/chantier/storage";
import { loadFollowUp } from "./chantier-follow-up-data";
import { fetchQuoteReminders } from "./money-data";
import { loadQuoteDraftCard, type QuoteDraftCardState } from "./quote-auto-draft";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Après l'acompte, la fiche devient la vue du chantier (F-22, maquette « Vue d'un chantier »). */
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

type AppointmentProps = ComponentProps<typeof ChantierAppointmentView>;

type Common = {
  c: ChantierDetail;
  rights: ChantierRights;
  team: ChantierTeamMember[] | null;
  /** Devis signé sur place : fin du délai sans paiement (L221-10, ADR 0484), sinon null. */
  onsitePaymentUntil: string | null;
  /** Avenants (lot 112 F1, ADR 0488) : tous pour le patron, ses brouillons pour le chef (RLS). */
  amendments: ChantierAmendment[];
  /** Métier demandé : outils de la vignette quand le chantier n'a pas de photo (F-454). */
  tradeCode: string | null;
};

export type ChantierAmendment = {
  id: string;
  number: number | null;
  status: "brouillon" | "envoye" | "signe" | "refuse" | "annule";
  total_ttc_cents: number;
  /** Lot 112 F2 (patron) : acompte demandé (dû ou payé) et trop-perçu à rembourser. */
  deposit: "a_payer" | "paye" | null;
  refund: boolean;
};

/** Patron ou chef d'équipe : l'ouvrier ne prépare pas d'avenant (la base lui refuse tout). */
async function loadAmendments(
  supabase: Client,
  chantierId: string,
  rights: ChantierRights,
): Promise<ChantierAmendment[]> {
  if (!rights.decisions) return [];
  const [{ data }, { data: payments }, { data: credits }] = await Promise.all([
    supabase
      .from("quote_amendments")
      .select("id, number, status, total_ttc_cents, payment_mode, deposit_percent")
      .eq("chantier_id", chantierId)
      .order("created_at"),
    rights.money
      ? supabase
          .from("payments")
          .select("amendment_id, status")
          .eq("chantier_id", chantierId)
          .eq("kind", "acompte_avenant")
      : Promise.resolve({ data: null }),
    rights.money
      ? supabase
          .from("invoices")
          .select("amendment_id")
          .eq("chantier_id", chantierId)
          .eq("kind", "avoir")
          .eq("refund_status", "a_rembourser")
      : Promise.resolve({ data: null }),
  ]);
  return (data ?? []).map((a) => {
    const asked =
      rights.money && a.status === "signe" && a.payment_mode === "acompte" && a.total_ttc_cents > 0;
    const paid = (payments ?? []).some((p) => p.amendment_id === a.id && p.status === "paye");
    return {
      id: a.id,
      number: a.number,
      status: a.status,
      total_ttc_cents: a.total_ttc_cents,
      deposit: asked ? (paid ? "paye" : "a_payer") : null,
      refund: (credits ?? []).some((c) => c.amendment_id === a.id),
    };
  });
}

/** Signature sur place encore dans les 7 jours (lot 111 D) : un avertissement, aucun blocage. */
async function loadOnsitePaymentUntil(supabase: Client, chantierId: string) {
  const { data } = await supabase
    .from("signature_requests")
    .select("consents, quotes!inner(chantier_id, signed_at)")
    .eq("quotes.chantier_id", chantierId)
    .eq("status", "signee")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const consents = data?.consents as { par?: string; hors_etablissement?: boolean } | null;
  const signedAt = (data?.quotes as { signed_at: string | null } | null)?.signed_at;
  if (consents?.par !== "sur_place" || consents.hors_etablissement !== true || !signedAt) {
    return null;
  }
  return onsitePaymentWaitUntil(signedAt, parisToday());
}

/**
 * Tout ce qu'affiche la fiche d'un chantier (ADR 0410) : vue du rendez-vous jusqu'à l'acompte
 * (F-18, F-21), puis vue du chantier (F-22). Lu au premier affichage et à chaque relecture.
 */
export type ChantierView =
  | { kind: "absent" }
  | (Common & { kind: "suivi"; data: FollowUpData })
  | (Common & {
      kind: "rdv";
      photoUrls: string[];
      trades: { code: string; label: string }[];
      hasDraft: boolean;
      /** Brouillon préparé dès l'acceptation (F-235) : visite fixée, devis pas encore envoyé. */
      draftCard: QuoteDraftCardState | null;
      sentQuote: AppointmentProps["sentQuote"];
      /** Dernière relance du devis en attente (F-454) ; absent : pas de relance à proposer. */
      remindedAt?: string | null | undefined;
      deposit: AppointmentProps["deposit"];
      invoice: AppointmentProps["invoice"];
      minDate: string;
      agenda: AppointmentAgenda | undefined;
      /** Photos de la visite (F-270, ADR 0466). */
      visitPhotoUrls: string[];
      /** Visite encore à venir : annulable après l'envoi du devis (F-270). */
      visitUpcoming: boolean;
    });

export async function loadChantierView(
  supabase: Client,
  teamPosition: TeamPosition,
  id: string,
): Promise<ChantierView> {
  // Place dans l'équipe (ADR 0241) : argent, décisions et attribution selon les droits.
  const rights = chantierRights(teamPosition);
  const [c, team] = await Promise.all([
    getChantierDetail(supabase, id),
    rights.assign ? getChantierTeam(supabase, id) : Promise.resolve(null),
  ]);
  if (!c) return { kind: "absent" };
  // Lancée tout de suite, attendue avec les autres lectures (un aller-retour de moins).
  const onsite = rights.money
    ? loadOnsitePaymentUntil(supabase, c.chantier.id)
    : Promise.resolve(null);
  const amendmentRows = loadAmendments(supabase, c.chantier.id, rights);
  const tradeRow = c.trade
    ? supabase.from("trades").select("code").eq("label", c.trade).limit(1).maybeSingle()
    : Promise.resolve({ data: null });
  if (FOLLOW_UP.includes(c.chantier.status)) {
    const [onsitePaymentUntil, data, amendments, { data: trade }] = await Promise.all([
      onsite,
      loadFollowUp(supabase, c, rights.money),
      amendmentRows,
      tradeRow,
    ]);
    const tradeCode = trade?.code ?? null;
    return { kind: "suivi", c, rights, team, onsitePaymentUntil, amendments, tradeCode, data };
  }
  const awaitingFirstQuote = rights.money && c.chantier.status === "rdv_planifie";
  const [
    { data: signed },
    { data: trades },
    { data: draft },
    { data: sentQuote },
    draftCard,
    onsitePaymentUntil,
    { data: visitRows },
    amendments,
    { data: trade },
    reminders,
  ] = await Promise.all([
    c.photos.length
      ? supabase.storage.from("project-photos").createSignedUrls(c.photos, 3600)
      : Promise.resolve({ data: [] }),
    supabase.from("trades").select("code, label").eq("active", true).order("sort_order"),
    supabase
      .from("quotes")
      .select("id")
      .eq("chantier_id", id)
      .eq("status", "brouillon")
      .maybeSingle(),
    // F-21 : dernière version envoyée (réponse du client, PDF).
    supabase
      .from("quotes")
      .select(
        "id, status, numero, total_ttc_cents, sent_at, valid_until, refusal_reason, client_message, signed_at",
      )
      .eq("chantier_id", id)
      .neq("status", "brouillon")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    awaitingFirstQuote ? loadQuoteDraftCard(supabase, c.id) : Promise.resolve(null),
    onsite,
    // Photos de la visite (F-270, ADR 0466), dans l'ordre d'ajout.
    supabase
      .from("visit_photos")
      .select("storage_path")
      .eq("chantier_id", c.chantier.id)
      .order("created_at"),
    amendmentRows,
    tradeRow,
    rights.money && c.chantier.status === "devis_envoye"
      ? fetchQuoteReminders(supabase)
      : Promise.resolve(null),
  ]);
  // F-31, F-35 : acompte du devis signé et sa facture.
  const [{ data: deposit }, { data: invoice }] =
    sentQuote?.status === "signe"
      ? await Promise.all([
          supabase
            .from("payments")
            .select("status, amount_cents, paid_at")
            .eq("quote_id", sentQuote.id)
            .eq("kind", "acompte")
            .in("status", ["en_attente", "en_cours", "paye"])
            .maybeSingle(),
          supabase
            .from("invoices")
            .select("id, numero")
            .eq("quote_id", sentQuote.id)
            .eq("kind", "acompte")
            .maybeSingle(),
        ])
      : [{ data: null }, { data: null }];
  const planned = c.chantier.status === "rdv_planifie" && c.appointment?.status === "planifie";
  const visitPaths = (visitRows ?? []).map((r) => r.storage_path);
  const visitUrls = await signedUrlMap(supabase, "chantier-photos", visitPaths);
  return {
    kind: "rdv",
    c,
    rights,
    team,
    onsitePaymentUntil,
    amendments,
    tradeCode: trade?.code ?? null,
    photoUrls: (signed ?? []).flatMap((p) => (p.signedUrl ? [p.signedUrl] : [])),
    trades: trades ?? [],
    hasDraft: draft !== null,
    draftCard,
    sentQuote,
    remindedAt: sentQuote ? reminders?.[sentQuote.id] : undefined,
    deposit,
    invoice,
    minDate: parisToday(),
    visitPhotoUrls: visitPaths.flatMap((path) => {
      const url = visitUrls.get(path);
      return url ? [url] : [];
    }),
    visitUpcoming:
      c.appointment?.status === "planifie" && Date.parse(c.appointment.starts_at) > Date.now(),
    // F-44 : créneaux libres et avertissements du tiroir « Modifier le rendez-vous ».
    agenda: planned ? await appointmentAgenda({ excludeChantierId: c.chantier.id }) : undefined,
  };
}
