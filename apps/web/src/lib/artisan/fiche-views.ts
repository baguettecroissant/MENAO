import "server-only";
import { conversationClosed, timeLeft, type TeamPosition } from "@menao/core";
import type { ComponentProps } from "react";
import type { ConversationMessage } from "@/components/messages/conversation";
import type { ExpenseDetailView } from "@/components/pro/expense-detail";
import type { RequestOpportunityView } from "@/components/pro/request-opportunity";
import { fr } from "@/i18n/fr";
import { appointmentAgenda } from "@/lib/artisan/agenda";
import { getChantierDetail } from "@/lib/artisan/chantiers";
import { loadChantierView, type ChantierView } from "@/lib/artisan/chantier-view";
import { expenseDocumentUrl, loadExpense } from "@/lib/artisan/expenses";
import { loadExpensePriceChanges } from "@/lib/artisan/library-invoices";
import { loadQuoteEditorView, type QuoteEditorView } from "@/lib/artisan/quote-editor-view";
import { getRequestDetail } from "@/lib/artisan/requests";
import { loadConversation } from "@/lib/messages/conversation";
import type { createClient } from "@/lib/supabase/server";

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
      closed: boolean;
    };

/** Fiche d'une dépense (F-62). */
export type ExpenseView =
  | { kind: "absent" }
  | ({ kind: "expense" } & Pick<ExpenseProps, "expense" | "documentUrl" | "priceChanges">);

/** Fiches à identifiant affichées par le navigateur (navigation sans serveur, ADR 0415). */
export type FicheViews = {
  chantier: ChantierView;
  demande: RequestView;
  conversation: ConversationView;
  depense: ExpenseView;
  /** Éditeur de devis du chantier (ADR 0411), même clé que `quoteEditorKey`. */
  "devis-editeur": QuoteEditorView;
};

export type FicheKind = keyof FicheViews;

export async function loadRequestView(supabase: Client, id: string): Promise<RequestView> {
  const r = await getRequestDetail(supabase, id);
  if (!r) return { kind: "absent" };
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
  ]);

  return {
    kind: "request",
    r,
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
  const [c, messages] = await Promise.all([
    getChantierDetail(supabase, id),
    loadConversation(supabase, id),
  ]);
  if (!c) return { kind: "absent" };
  return {
    kind: "conversation",
    title: c.chantier.title,
    clientName:
      [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") ||
      fr.pro.followUp.yourClientFallback,
    phone: c.client.phone ?? null,
    messages,
    closed: conversationClosed(c.chantier.status),
  };
}

export async function loadExpenseView(supabase: Client, id: string): Promise<ExpenseView> {
  const expense = await loadExpense(supabase, id);
  if (!expense) return { kind: "absent" };
  const [documentUrl, priceChanges] = await Promise.all([
    expense.document_path ? expenseDocumentUrl(supabase, expense.document_path) : null,
    // Prix d'achat que cette facture permet de mettre à jour (F-149, lot 44).
    expense.lines.length > 0
      ? loadExpensePriceChanges(supabase, id, expense.issued_on)
      : Promise.resolve(null),
  ]);
  return { kind: "expense", expense, documentUrl, priceChanges };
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
    demande: () => loadRequestView(supabase, id),
    conversation: () => loadConversationView(supabase, id),
    depense: () => loadExpenseView(supabase, id),
    "devis-editeur": () => loadQuoteEditorView(supabase, artisanId, teamPosition === "patron", id),
  };
  return views[kind]();
}
