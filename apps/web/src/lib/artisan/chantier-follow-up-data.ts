import "server-only";
import {
  chantierPayments,
  chantierProfit,
  journalSummary,
  parseChantierMoneySummary,
  parseChantierProfits,
  scheduleStatus,
  trancheAmount,
  workDayRank,
} from "@menao/core";
import type { FollowUpData } from "@/components/pro/chantier-follow-up";
import { appointmentAgenda } from "@/lib/artisan/agenda";
import type { ChantierDetail } from "@/lib/artisan/chantiers";
import { updateAuthorMap } from "@/lib/chantier/authors";
import { signedUrlMap } from "@/lib/chantier/storage";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Données du suivi d'un chantier (F-22) : devis, paiements, journal, réception, avis… */
export async function loadFollowUp(
  supabase: Client,
  c: ChantierDetail,
  /** Droit « argent » (ADR 0241) : sans lui, la rentabilité n'est pas lue. */
  money = true,
): Promise<FollowUpData> {
  const id = c.chantier.id;
  const status = c.chantier.status;
  // Rentabilité du chantier (F-301, ADR 0494) : totaux de la base et dépenses rattachées, lancés
  // tout de suite et attendus avec le reste.
  const profitRows = money
    ? Promise.all([
        supabase.rpc("artisan_chantier_profits", { p_chantier_id: id }),
        supabase
          .from("expenses")
          .select("id, title, supplier_name, kind, issued_on, total_ht_cents")
          .eq("chantier_id", id)
          .order("issued_on")
          .order("created_at"),
      ])
    : null;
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
    { data: conversations },
    { data: clientRating },
    { data: ratingsVisible },
    { data: updateAuthors },
    { data: reserveRows },
    { data: moneySummary },
    { data: signedAmendments },
    { data: workSlots },
  ] = await Promise.all([
    supabase
      .from("quotes")
      .select(
        "id, status, numero, sent_at, signed_at, total_ttc_cents, start_date, payment_schedule",
      )
      .eq("chantier_id", id)
      .neq("status", "brouillon")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("payments")
      .select("quote_id, kind, status, amount_cents, paid_at")
      .eq("chantier_id", id),
    supabase
      .from("invoices")
      .select(
        "id, numero, kind, issued_on, total_ttc_cents, credited_invoice_id, avenant:document->amendment->number",
      )
      .eq("chantier_id", id)
      .order("issued_on"),
    supabase
      .from("chantier_updates")
      .select("id, kind, message, storage_path, created_at")
      .eq("chantier_id", id),
    supabase
      .from("chantier_events")
      .select("created_at")
      .eq("chantier_id", id)
      .eq("event", "fin_declaree")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // F-25, F-26 : PV de réception et date de réception.
    supabase
      .from("receptions")
      .select("id, numero, status, reserves, signed_at, lift_signaled_at")
      .eq("chantier_id", id)
      .maybeSingle(),
    supabase
      .from("chantier_events")
      .select("created_at")
      .eq("chantier_id", id)
      .eq("to_status", "receptionne")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // F-28 : avis du client sur ce chantier.
    supabase
      .from("reviews")
      .select(
        "id, score, quality, delays, communication, cleanliness, value_for_money, comment, status, moderation_reason, reply",
      )
      .eq("chantier_id", id)
      .maybeSingle(),
    // F-42 : signalement de l'artisan en cours sur ce chantier.
    supabase
      .from("tickets")
      .select("id")
      .eq("chantier_id", id)
      .eq("type", "litige")
      .neq("status", "resolu")
      .maybeSingle(),
    // F-40 : dernier échange, pour la carte « Messagerie avec … ».
    supabase.rpc("my_conversations"),
    // F-23 : note de l'artisan sur son client (après la clôture).
    supabase
      .from("client_ratings")
      .select("welcome, clarity, payment, created_at")
      .eq("chantier_id", id)
      .maybeSingle(),
    supabase.rpc("client_ratings_visible"),
    // Auteur des entrées des collègues (ADR 0243).
    supabase.rpc("chantier_update_authors", { p_chantier_id: id }),
    // Photos des réserves du client, visibles avant la signature du PV (F-270, ADR 0466).
    supabase
      .from("reception_photos")
      .select("storage_path")
      .eq("chantier_id", id)
      .eq("phase", "reserve")
      .order("created_at"),
    // Argent du chantier (F-297) : avenants, situations, reste au solde (app.quote_balance).
    // Réservé au patron et au chef d'équipe (droit « argent ») : sinon une erreur, ignorée.
    supabase.rpc("chantier_money_summary", { p_chantier_id: id }),
    // Avenants signés (lot 112 F1) : documents du dossier. Patron seulement (RLS) : le chef ne
    // lit que ses brouillons, l'ouvrier rien.
    supabase
      .from("quote_amendments")
      .select("id, quote_id, number, signed_at")
      .eq("chantier_id", id)
      .eq("status", "signe")
      .order("signed_at"),
    // Jours de travaux posés dans l'agenda : « jour 3 sur 8 » pendant les travaux (F-454).
    supabase.from("chantier_work_slots").select("starts_at").eq("chantier_id", id),
  ]);
  const summary = parseChantierMoneySummary(moneySummary);
  const [{ data: profits }, { data: chantierExpenses }] = (await profitRows) ?? [
    { data: null },
    { data: null },
  ];
  const profitRow = parseChantierProfits(profits)[0];
  const reservePaths = (reserveRows ?? []).map((r) => r.storage_path);
  const journalPaths = journalSummary(
    (updates ?? []).map((u) => ({
      id: u.id,
      kind: u.kind,
      message: u.message,
      storagePath: u.storage_path,
      createdAt: u.created_at,
    })),
  ).photos;
  const [journalPhotoUrls, projectPhotoUrls, agenda, reserveUrls] = await Promise.all([
    signedUrlMap(supabase, "chantier-photos", journalPaths),
    signedUrlMap(supabase, "project-photos", c.photos),
    // F-44 : avertissements de la date de démarrage (absence, hors horaires, conflit).
    status === "acompte_paye" || status === "planifie"
      ? appointmentAgenda({ excludeChantierId: id, withSuggestions: false })
      : undefined,
    signedUrlMap(supabase, "chantier-photos", reservePaths),
  ]);
  // Dernière photo du fil : bandeau de la fiche (lot 102, ADR 0444).
  const coverPath = [...(updates ?? [])]
    .filter((u) => u.storage_path && journalPhotoUrls.has(u.storage_path))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.storage_path;
  return {
    quote,
    money: summary ? chantierPayments(summary) : null,
    // Marge : Premium et Ultimate (ADR 0643), la base ne répond rien en Base. Les dépenses du
    // chantier signé restent dans toutes les formules.
    profit: profitRow ? chantierProfit(profitRow) : null,
    expenses:
      money && quote?.status === "signe" && status !== "annule" ? (chantierExpenses ?? []) : null,
    // Échéancier du devis signé et état de chaque tranche (scheduleStatus, @menao/core).
    schedule:
      quote?.status === "signe"
        ? scheduleStatus(
            (quote.payment_schedule ?? []) as {
              trigger: string;
              percent?: number;
              amount_cents?: number;
            }[],
            (payments ?? [])
              .filter((p) => p.quote_id === quote.id)
              .map((p) => ({ kind: p.kind, status: p.status, paidAt: p.paid_at })),
          )
        : [],
    workDay:
      status === "en_cours"
        ? workDayRank(
            (workSlots ?? []).map((w) => ({ startsAt: w.starts_at })),
            new Date(),
          )
        : null,
    coverUrl: coverPath ? (journalPhotoUrls.get(coverPath) ?? null) : null,
    // Paiement au démarrage prévu par le devis (F-146), 0 s'il n'y en a pas.
    startTrancheCents: trancheAmount(
      (quote?.payment_schedule ?? []) as { trigger: string; amount_cents: number }[],
      "demarrage",
    ),
    payments: payments ?? [],
    invoices: invoices ?? [],
    signedAmendments: signedAmendments ?? [],
    updates: updates ?? [],
    finishedAt: finished?.created_at ?? null,
    reception,
    receivedAt: received?.created_at ?? null,
    review,
    openTicketId: openTicket?.id ?? null,
    conversation: (conversations ?? []).find((row) => row.chantier_id === id) ?? null,
    clientRating,
    ratingsVisible: ratingsVisible === true,
    updateAuthors: updateAuthorMap(updateAuthors),
    journalPhotoUrls,
    projectPhotoUrls,
    agenda,
    reservePhotoUrls: reservePaths.flatMap((path) => {
      const url = reserveUrls.get(path);
      return url ? [url] : [];
    }),
  };
}
