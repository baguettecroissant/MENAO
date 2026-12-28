import "server-only";
import {
  belowMarginAlert,
  chantierRecapSummary,
  conversationLock,
  DEFAULT_DEPOSIT_PERCENT,
  formatRateBp,
  parisToday,
  quoteStartDateError,
  timeLeft,
  type ChantierStatus,
  type ConversationBlock,
  type ConversationLock,
  type TeamPosition,
} from "@menao/core";
import {
  quoteDocumentModel,
  quotePdfData,
  type QuoteDocument,
  type QuoteDocumentModel,
  type QuotePdfData,
} from "@menao/documents";
import type { ComponentProps } from "react";
import type { ConversationMessage } from "@/components/messages/conversation";
import type { ExpenseDetailView } from "@/components/pro/expense-detail";
import type { RequestOpportunityView } from "@/components/pro/request-opportunity";
import { fr } from "@/i18n/fr";
import { addressLine, formatDayTimeInline } from "@/lib/format";
import { appointmentAgenda } from "@/lib/artisan/agenda";
import { getChantierDetail } from "@/lib/artisan/chantiers";
import { loadChantierView, type ChantierView } from "@/lib/artisan/chantier-view";
import { expenseDocumentUrl, loadExpense } from "@/lib/artisan/expenses";
import { loadExpensePriceChanges } from "@/lib/artisan/library-invoices";
import { fetchEInvoiceOriginalUrl } from "@/lib/artisan/money-data";
import { marginAlertBp, savedQuoteMargin } from "@/lib/artisan/library";
import { loadQuoteDraftCard } from "@/lib/artisan/quote-auto-draft";
import { loadQuoteEditorView, type QuoteEditorView } from "@/lib/artisan/quote-editor-view";
import { getRequestDetailWithRaw } from "@/lib/artisan/requests";
import { requestSizeView } from "@/lib/artisan/request-size";
import { documentLogoUrl } from "@/lib/documents/logo";
import { loadConversation, loadConversationBlock } from "@/lib/messages/conversation";
import type { createClient } from "@/lib/supabase/server";
import { mustRead } from "@/lib/supabase/must-read";

type Client = Awaited<ReturnType<typeof createClient>>;

type RequestProps = ComponentProps<typeof RequestOpportunityView>;
type ExpenseProps = ComponentProps<typeof ExpenseDetailView>;

/**
 * Opportunité (F-17) : ce qu'affiche la fiche d'une demande, ou le chantier qui l'a remplacée
 * une fois le rendez-vous fixé (F-18).
 */
export type RequestView =
  | { kind: "absent" }
  | { kind: "chantier"; chantierId: string }
  | ({ kind: "request" } & Omit<RequestProps, "minDate" | "base" | "example">);

/** Conversation avec le client d'un chantier (F-40). */
export type ConversationView =
  | { kind: "absent" }
  | {
      kind: "conversation";
      title: string;
      clientName: string;
      phone: string | null;
      messages: ConversationMessage[];
      hasOlder: boolean;
      /** Pourquoi l'écriture est fermée (chantier, blocage F-344) ; null : on peut écrire. */
      lock: ConversationLock;
      block: ConversationBlock;
      /** Outils de la messagerie riche (F-331), sans les droits (connus de l'espace). */
      firstName: string | null;
      visitLabel: string | null;
      address: string | null;
      /** Réponses enregistrées par le patron (null : réponses de départ). */
      templates: unknown;
    };

/** Fiche d'une dépense (F-62). */
export type ExpenseView =
  | { kind: "absent" }
  | ({ kind: "expense" } & Pick<
      ExpenseProps,
      "expense" | "documentUrl" | "priceChanges" | "originalUrl"
    >);

/** En-tête des étapes du devis (aperçu, envoi). */
type QuoteStepHeader = {
  chantierTitle: string;
  client: string | null;
  place: string | null;
};

/** Le devis ne se prépare plus (chantier avancé) ou n'a pas encore de lignes : autre écran. */
type QuoteStepRedirect = { kind: "redirect"; to: string };

/** Aperçu du brouillon (F-20) : miniature et récapitulatif. */
export type QuotePreviewView =
  | { kind: "absent" }
  | QuoteStepRedirect
  | {
      kind: "preview";
      header: QuoteStepHeader;
      draftId: string;
      model: QuoteDocumentModel;
      logoUrl: string | null;
      clientFirstName: string | null;
      recap: [string, string][];
    };

/** Envoi du devis (F-21) : échéancier, dates, alerte de marge, assurance. */
export type QuoteSendView =
  | { kind: "absent" }
  | QuoteStepRedirect
  | {
      kind: "send";
      header: QuoteStepHeader;
      insured: boolean;
      quoteId: string;
      totalTtcCents: number;
      defaultDeposit: number;
      defaultStart: number;
      minStartDate: string;
      /** Validité par défaut de l'entreprise (F-236) et date du jour (Paris), AAAA-MM-JJ. */
      validityDays: number;
      today: string;
      /** Dates des travaux de la version précédente (nouvelle version d'un devis), reprises à l'envoi. */
      previousDates: { startDate: string | null; durationDays: string | null };
      margin: { client: string; title: string; reviewHref: string } | null;
      /** Retenue de garantie du devis (lot 114) : la tranche de réception est nette (F-308). */
      retention: QuotePdfData["retention"];
      /** `mine` : client du carnet, devis envoyé par lien (F-285, ADR 0480). */
      client: { name: string; email: string | null; phone: string | null; mine: boolean };
      chantier: { title: string; summary: string | null };
    };

/** « Signaler un problème » (F-42) ; un litige déjà ouvert s'affiche à la place. */
export type ReportView =
  | { kind: "absent" }
  | { kind: "open"; ticketId: string }
  | { kind: "report"; title: string; status: ChantierStatus };

/** Fiches à identifiant affichées par le navigateur (navigation sans serveur, ADR 0415). */
export type FicheViews = {
  chantier: ChantierView;
  demande: RequestView;
  conversation: ConversationView;
  depense: ExpenseView;
  /** Éditeur de devis du chantier (ADR 0411), même clé que `quoteEditorKey`. */
  "devis-editeur": QuoteEditorView;
  /** Aperçu et envoi du devis (lot C, ADR 0416). */
  "devis-apercu": QuotePreviewView;
  "devis-envoi": QuoteSendView;
  signalement: ReportView;
};

export type FicheKind = keyof FicheViews;

export async function loadRequestView(
  supabase: Client,
  id: string,
  artisanId: string,
): Promise<RequestView> {
  const found = await getRequestDetailWithRaw(supabase, id);
  if (!found) return { kind: "absent" };
  const r = found.detail;
  if (r.chantier_id) return { kind: "chantier", chantierId: r.chantier_id };

  const left = r.status === "envoyee" ? timeLeft(new Date(r.expires_at), new Date()) : null;
  // En attente de réponse, ou acceptée avant la phase 3 sans rendez-vous (ADR 0016).
  const open = (r.status === "envoyee" && left !== null) || r.status === "acceptee";
  const [
    { data: signed },
    { data: trades },
    agenda,
    { data: reputation },
    { data: partnerRows },
    { data: proposal },
    draftCard,
    { data: range },
    { data: inbox },
  ] = await Promise.all([
    r.photos.length
      ? supabase.storage.from("project-photos").createSignedUrls(r.photos, 3600)
      : Promise.resolve({ data: [] }),
    supabase.from("trades").select("code, label").eq("active", true).order("sort_order"),
    // F-44 : créneaux libres et avertissements du tiroir « Fixer un rendez-vous ».
    open ? appointmentAgenda() : undefined,
    // F-23 : moyenne des notes du client par les artisans, si l'équipe l'a rendue visible.
    supabase.rpc("client_reputation", { p_request_id: r.id }),
    // « Recommander un partenaire » (ADR 0174) : partenaires du réseau de parrainage.
    supabase.rpc("partner_recommendation_options", { p_request_id: r.id }),
    // Accepter en un toucher (ADR 0222) : créneaux proposés, en attente du choix du client.
    supabase
      .from("appointment_proposals")
      .select("slots")
      .eq("request_id", r.id)
      .eq("status", "proposee")
      .maybeSingle(),
    // Brouillon de devis préparé dès l'acceptation (F-235), avant même le choix du créneau.
    r.status === "acceptee" ? loadQuoteDraftCard(supabase, r.id) : Promise.resolve(null),
    // Taille de chantiers de l'artisan (F-334, ADR 0517) : carte de taille et rappel au refus.
    supabase
      .from("artisans")
      .select("job_min_cents, job_max_cents")
      .eq("id", artisanId)
      .maybeSingle(),
    // Métier et distance, comme dans la liste des demandes (F-454).
    supabase
      .rpc("artisan_inbox")
      .eq("request_id", r.id)
      .select("trade_code, distance_km")
      .maybeSingle(),
  ]);
  const jobRange = { minCents: range?.job_min_cents ?? 0, maxCents: range?.job_max_cents ?? null };

  return {
    kind: "request",
    draftCard,
    r,
    size: requestSizeView(found.raw, jobRange),
    jobRange,
    tradeCode: inbox?.trade_code ?? null,
    km: inbox?.distance_km ?? null,
    photoUrls: (signed ?? []).flatMap((p) => (p.signedUrl ? [p.signedUrl] : [])),
    left,
    open,
    trades: trades ?? [],
    agenda,
    proposedSlots: proposal?.slots ?? null,
    clientReputation: reputation?.[0] ?? null,
    partners: (partnerRows ?? []).map((o) => ({
      projectId: o.project_id,
      trade: o.trade_label,
      sameProject: o.same_project,
      artisanId: o.artisan_id,
      name: o.display_name,
      recommended: o.recommended,
    })),
  };
}

export async function loadConversationView(
  supabase: Client,
  id: string,
): Promise<ConversationView> {
  const [c, page, { data: templates }, block] = await Promise.all([
    getChantierDetail(supabase, id),
    loadConversation(supabase, id),
    supabase.rpc("my_message_templates"),
    loadConversationBlock(supabase, id),
  ]);
  if (!c) return { kind: "absent" };
  const visit =
    c.appointment?.status === "planifie" && Date.parse(c.appointment.starts_at) > Date.now()
      ? formatDayTimeInline(c.appointment.starts_at)
      : null;
  const town = [c.code_postal, c.ville_nom].filter(Boolean).join(" ");
  const address = c.adresse ? addressLine(c.adresse, town) : town;
  return {
    kind: "conversation",
    title: c.chantier.title,
    clientName:
      [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") ||
      fr.pro.followUp.yourClientFallback,
    phone: c.client.phone ?? null,
    messages: page.messages,
    hasOlder: page.hasOlder,
    lock: conversationLock(c.chantier.status, block),
    block,
    firstName: c.client.first_name ?? null,
    visitLabel: visit,
    address: c.adresse ? address : null,
    templates: templates ?? null,
  };
}

export async function loadExpenseView(supabase: Client, id: string): Promise<ExpenseView> {
  const expense = await loadExpense(supabase, id);
  if (!expense) return { kind: "absent" };
  const [documentUrl, priceChanges, originalUrl] = await Promise.all([
    expense.document_path ? expenseDocumentUrl(supabase, expense.document_path) : null,
    // Prix d'achat que cette facture permet de mettre à jour (F-149, lot 44).
    expense.lines.length > 0
      ? loadExpensePriceChanges(supabase, id, expense.issued_on)
      : Promise.resolve(null),
    // Facture électronique (lot 119) : le fichier reçu du fournisseur.
    expense.origin === "facture_electronique"
      ? fetchEInvoiceOriginalUrl(supabase, { expenseId: id })
      : null,
  ]);
  return { kind: "expense", expense, documentUrl, priceChanges, originalUrl };
}

const QUOTE_STATUSES = new Set<ChantierStatus>(["rdv_planifie", "devis_en_revision"]);
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Lendemain d'une date AAAA-MM-JJ. */
const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

type ChantierDetail = NonNullable<Awaited<ReturnType<typeof getChantierDetail>>>;

function quoteStepHeader(c: ChantierDetail): QuoteStepHeader {
  return {
    chantierTitle: c.chantier.title,
    client: [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") || null,
    place: [c.code_postal, c.ville_nom].filter(Boolean).join(" ") || null,
  };
}

/** Brouillon du devis et son document, si le chantier en attend un. */
async function quoteDraft(supabase: Client, id: string) {
  const c = await getChantierDetail(supabase, id);
  if (!c) return { kind: "absent" } as const;
  if (!QUOTE_STATUSES.has(c.chantier.status)) {
    return { kind: "redirect", to: `/pro/chantiers/${id}` } as const;
  }
  const draft = await mustRead(() =>
    supabase
      .from("quotes")
      .select("id, total_ttc_cents, supersedes_id")
      .eq("chantier_id", id)
      .eq("status", "brouillon")
      .maybeSingle(),
  );
  const document = draft
    ? await mustRead(() => supabase.rpc("quote_document", { p_quote_id: draft.id }))
    : null;
  const doc = document ? (document as unknown as QuoteDocument) : null;
  const quote = doc ? quotePdfData(doc) : null;
  if (!draft || !doc || !quote || quote.lines.length === 0) {
    return { kind: "redirect", to: `/pro/chantiers/${id}/devis` } as const;
  }
  return { kind: "draft", c, draft, doc, quote } as const;
}

export async function loadQuotePreviewView(
  supabase: Client,
  id: string,
): Promise<QuotePreviewView> {
  const found = await quoteDraft(supabase, id);
  if (found.kind !== "draft") return found;
  const { c, draft, doc, quote } = found;
  const t = fr.pro.quote.preview.recap;
  const header = quoteStepHeader(c);
  return {
    kind: "preview",
    header,
    draftId: draft.id,
    model: quoteDocumentModel(quote),
    logoUrl: await documentLogoUrl(supabase, doc.issuer.logo_path),
    clientFirstName: c.client.first_name,
    recap: [
      ...(header.client ? ([[t.client, header.client]] as [string, string][]) : []),
      [t.lines, String(quote.lines.length)],
      [t.totalHt, euros.format(quote.totals.totalHtCents / 100)],
      [t.totalTtc, euros.format(quote.totals.totalTtcCents / 100)],
    ],
  };
}

export async function loadQuoteSendView(
  supabase: Client,
  artisanId: string,
  id: string,
): Promise<QuoteSendView> {
  const [found, { data: artisan }] = await Promise.all([
    quoteDraft(supabase, id),
    supabase
      .from("artisans")
      .select("default_deposit_percent, default_start_percent")
      .eq("id", artisanId)
      .single(),
  ]);
  if (found.kind !== "draft") return found;
  const { c, draft, quote } = found;
  const t = fr.pro.quote;
  // Mêmes exigences que l'envoi en base (F-20) : assureur, numéro, couverture, non échue.
  const insurance = quote.issuer.insurance;
  // Activité non soumise à la décennale (audit du 31/10/2026) : rien à exiger.
  const insured =
    quote.issuer.insuranceExempt === true ||
    Boolean(insurance?.insurer && insurance.policy && insurance.coverage);
  // Alerte avant l'envoi (ADR 0294) : seulement si l'artisan a fixé un seuil ; l'envoi reste libre.
  const [margin, alertBp, { data: previous }] = await Promise.all([
    savedQuoteMargin(supabase, draft.id),
    marginAlertBp(supabase),
    draft.supersedes_id
      ? supabase
          .from("quotes")
          .select("start_date, duration_days")
          .eq("id", draft.supersedes_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const lowMargin = belowMarginAlert(margin.markupBp, alertBp);
  const clientName = [c.client.first_name, c.client.last_name].filter(Boolean).join(" ");
  return {
    kind: "send",
    header: quoteStepHeader(c),
    insured,
    quoteId: draft.id,
    totalTtcCents: draft.total_ttc_cents,
    defaultDeposit: artisan?.default_deposit_percent ?? DEFAULT_DEPOSIT_PERCENT,
    defaultStart: artisan?.default_start_percent ?? 0,
    minStartDate: nextDay(parisToday()),
    validityDays: quote.validityDays,
    retention: quote.retention ?? null,
    today: parisToday(),
    // Une date de début déjà passée n'est pas reprise : l'envoi la refuserait.
    previousDates: {
      startDate:
        previous?.start_date && !quoteStartDateError(previous.start_date, parisToday())
          ? previous.start_date
          : null,
      durationDays: previous?.duration_days ? String(previous.duration_days) : null,
    },
    margin:
      lowMargin && margin.markupBp !== null && alertBp !== null
        ? {
            client: clientName || t.library.confirmClient,
            title: t.library.belowTitle(formatRateBp(margin.markupBp), formatRateBp(alertBp)),
            reviewHref: `/pro/chantiers/${id}/devis`,
          }
        : null,
    client: {
      name: c.carnet?.display_name ?? clientName,
      email: c.client.email ?? null,
      phone: c.client.phone ?? null,
      mine: c.origin === "client",
    },
    chantier: {
      title: c.chantier.title,
      // Sans redire le titre (F-265, point 48).
      summary: chantierRecapSummary(c.chantier.title, c.summary ?? null),
    },
  };
}

export async function loadReportView(supabase: Client, id: string): Promise<ReportView> {
  const [c, open] = await Promise.all([
    getChantierDetail(supabase, id),
    mustRead(() =>
      supabase
        .from("tickets")
        .select("id")
        .eq("chantier_id", id)
        .eq("type", "litige")
        .neq("status", "resolu")
        .maybeSingle(),
    ),
  ]);
  if (!c) return { kind: "absent" };
  if (open) return { kind: "open", ticketId: open.id };
  return { kind: "report", title: c.chantier.title, status: c.chantier.status };
}

/** Lecture d'une fiche, avec les mêmes droits que sa page (RLS, place dans l'équipe). */
export function loadFiche<K extends FicheKind>(
  supabase: Client,
  { teamPosition, artisanId }: { teamPosition: TeamPosition; artisanId: string },
  kind: K,
  id: string,
): Promise<FicheViews[K]> {
  const views: { [Kind in FicheKind]: () => Promise<FicheViews[Kind]> } = {
    chantier: () => loadChantierView(supabase, teamPosition, id),
    demande: () => loadRequestView(supabase, id, artisanId),
    conversation: () => loadConversationView(supabase, id),
    depense: () => loadExpenseView(supabase, id),
    "devis-editeur": () => loadQuoteEditorView(supabase, artisanId, teamPosition === "patron", id),
    "devis-apercu": () => loadQuotePreviewView(supabase, id),
    "devis-envoi": () => loadQuoteSendView(supabase, artisanId, id),
    signalement: () => loadReportView(supabase, id),
  };
  return views[kind]();
}
