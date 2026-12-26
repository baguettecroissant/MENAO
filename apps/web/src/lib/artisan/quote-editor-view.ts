import "server-only";
import { QUOTE_SECTION_MAX_LENGTH, parseAiAgents, refreshLineCosts } from "@menao/core";
import { voiceDraftLines, type QuoteLineInput } from "@menao/validation";
import type { ComponentProps } from "react";
import type { QuoteEditor } from "@/components/pro/quote-editor";
import type { QuoteHeader } from "@/components/pro/quote-header";
import { getChantierDetail } from "@/lib/artisan/chantiers";
import { loadLibrary, marginAlertBp, quoteLineCosts } from "@/lib/artisan/library";
import { linesOfWork, pastQuoteLines } from "@/lib/artisan/quote-articles";
import { pendingDraftLines } from "@/lib/artisan/quote-auto-draft";
import { editorLine } from "@/lib/artisan/quote-lines";
import type { createClient } from "@/lib/supabase/server";
import { mustRead } from "@/lib/supabase/must-read";

type Client = Awaited<ReturnType<typeof createClient>>;

type EditorProps = ComponentProps<typeof QuoteEditor>;
type HeaderProps = ComponentProps<typeof QuoteHeader>;

/**
 * Tout ce qu'affiche l'éditeur de devis (F-19, mode appli, ADR 0411) : lu au premier affichage et
 * à chaque relecture. `closed` : le chantier n'attend plus de devis, retour à sa fiche.
 */
export type QuoteEditorView =
  | { kind: "absent" }
  | { kind: "closed" }
  | {
      kind: "editor";
      header: Pick<HeaderProps, "chantierTitle" | "appointmentAt" | "client" | "place">;
      /** Logo des documents (ADR 0300) : rappelé au patron tant qu'il manque. */
      logoUserId: string | null;
      editor: Required<
        Pick<
          EditorProps,
          | "initialLines"
          | "saved"
          | "assujettiTva"
          | "savedDictation"
          | "conversation"
          | "voiceDraft"
          | "tenders"
          | "initialCosts"
          | "margin"
          | "requestId"
          | "autoDraft"
          | "fromAutoDraft"
          | "clientFirstName"
          | "proposedVatBp"
          | "initialTerms"
          | "pastQuotes"
          | "templates"
        >
      >;
    };

export async function loadQuoteEditorView(
  supabase: Client,
  artisanId: string,
  patron: boolean,
  id: string,
): Promise<QuoteEditorView> {
  const c = await getChantierDetail(supabase, id);
  if (!c) return { kind: "absent" };
  if (c.chantier.status !== "rdv_planifie" && c.chantier.status !== "devis_en_revision") {
    return { kind: "closed" };
  }

  const [
    draft,
    artisan,
    { data: dictation },
    { data: agents },
    { data: voiceDraft },
    { data: tenders },
    pastQuotes,
  ] = await Promise.all([
    // Brouillon illisible un instant : jamais un éditeur vide, que l'enregistrement écraserait (F-406).
    mustRead(() =>
      supabase
        .from("quotes")
        .select(
          "id, discount_percent_bp, discount_amount_cents, note, retention_mode, retention_percent, quote_lines(position, type, designation, description, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, section, is_option, unit_label)",
        )
        .eq("chantier_id", id)
        .eq("status", "brouillon")
        .maybeSingle(),
    ),
    mustRead(() =>
      supabase.from("artisans").select("assujetti_tva, logo_path").eq("id", artisanId).single(),
    ),
    supabase.from("quote_dictations").select("transcript").eq("chantier_id", id).maybeSingle(),
    // Devis avec Manon (ADR 0234) : inclus dans la formule ? Lignes d'un appel non reprises ?
    supabase.rpc("my_ai_agents"),
    supabase
      .from("voice_quote_drafts")
      .select("lines")
      .eq("chantier_id", id)
      .is("settled_at", null)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Appels d'offres de l'entreprise (ADR 0289) : un DPGF chiffré se reprend dans le devis. Ceux
    // qui n'ont encore aucun prix n'ont rien à y apporter.
    supabase
      .from("tenders")
      .select("id, name, client_name, tender_lines!inner(id)")
      .not("imported_at", "is", null)
      .not("tender_lines.unit_price_ht_cents", "is", null)
      .limit(1, { referencedTable: "tender_lines" })
      .order("created_at", { ascending: false })
      .limit(30),
    // Lignes des derniers devis envoyés : propositions, « Mes articles » et « Oublis possibles ».
    pastQuoteLines(supabase, artisanId, id),
  ]);
  // Brouillon préparé dès l'acceptation (F-235, ADR 0433), pas encore repris ni écarté.
  const autoLines = await pendingDraftLines(supabase, c.id);
  // Bibliothèque et marge (ADR 0294) : coût privé des lignes, seuil d'alerte de l'entreprise.
  const [costs, alertBp, { data: presentation }] = await Promise.all([
    draft ? quoteLineCosts(supabase, draft.id) : Promise.resolve(new Map()),
    marginAlertBp(supabase),
    // TVA proposée par « Mes réglages de devis » (F-236, ADR 0434).
    supabase
      .from("artisan_pricing_settings")
      .select("default_vat_bp")
      .eq("artisan_id", artisanId)
      .maybeSingle(),
  ]);
  const sorted = [...(draft?.quote_lines ?? [])].sort((a, b) => a.position - b.position);
  const lines: QuoteLineInput[] = sorted.map(editorLine);
  // Coût à jour des lignes reprises de la bibliothèque (F-265, point 45) : un coût ajouté à
  // l'ouvrage depuis vaut aussi pour la ligne déjà au devis ; enregistré aussitôt.
  let savedCosts = sorted.map((l) => costs.get(l.position) ?? null);
  if (draft && savedCosts.some((c) => c?.workId)) {
    // Bibliothèque illisible : le devis s'ouvre avec les coûts enregistrés.
    const library = await loadLibrary(supabase, { seed: false }).catch(() => null);
    const refreshed = library
      ? refreshLineCosts(
          lines,
          savedCosts,
          new Map(library.works.map((w) => [w.id, linesOfWork(w)])),
        )
      : null;
    if (refreshed?.changed) {
      savedCosts = refreshed.costs;
      await supabase.rpc("artisan_save_quote_costs", {
        p_quote_id: draft.id,
        p_costs: sorted.map((l, i) => ({
          position: l.position,
          unitCostCents: savedCosts[i]?.unitCostCents ?? null,
          workId: savedCosts[i]?.workId ?? null,
          origin: savedCosts[i]?.origin ?? null,
        })),
      });
    }
  }
  // Pas encore de devis enregistré : l'éditeur s'ouvre sur le brouillon de MENAO.
  const fromAutoDraft = !draft && autoLines !== null;
  const appointment = c.appointment?.status === "planifie" ? c.appointment : null;
  const logoUserId =
    patron && artisan && !artisan.logo_path
      ? ((await supabase.auth.getClaims()).data?.claims.sub ?? null)
      : null;

  return {
    kind: "editor",
    header: {
      chantierTitle: c.chantier.title,
      appointmentAt: appointment?.starts_at ?? null,
      client: [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") || null,
      place: [c.code_postal, c.ville_nom].filter(Boolean).join(" ") || null,
    },
    logoUserId,
    editor: {
      initialLines: fromAutoDraft
        ? autoLines.map((l) => ({
            type: l.type,
            designation: l.designation,
            description: l.description,
            quantityMilli: l.quantityMilli,
            unit: l.unit,
            unitPriceHtCents: l.unitPriceHtCents,
            vatRateBp: l.vatRateBp,
            // Partie du brouillon de MENAO (« Salle de bains ») : devient la partie du devis.
            ...(l.origin?.group
              ? { section: l.origin.group.slice(0, QUOTE_SECTION_MAX_LENGTH) }
              : {}),
          }))
        : lines,
      saved: Boolean(draft),
      assujettiTva: artisan?.assujetti_tva ?? true,
      savedDictation: dictation?.transcript ?? null,
      conversation: parseAiAgents(agents).agents.conversationalQuote,
      voiceDraft: voiceDraftLines(voiceDraft?.lines),
      tenders: (tenders ?? []).map(({ id, name, client_name: client }) => ({ id, name, client })),
      initialCosts: fromAutoDraft
        ? autoLines.map((l) => ({
            unitCostCents: l.unitCostCents,
            workId: l.workId,
            origin: l.origin,
          }))
        : savedCosts,
      margin: { alertBp },
      requestId: c.id,
      // Devis déjà enregistré : le brouillon se propose à côté (« Ajouter au devis » ou « Écarter »).
      autoDraft: draft ? autoLines : null,
      fromAutoDraft,
      clientFirstName: c.client.first_name ?? null,
      proposedVatBp: presentation?.default_vat_bp ?? null,
      initialTerms: {
        discountPercentBp: draft?.discount_percent_bp ?? null,
        discountAmountCents: draft?.discount_amount_cents ?? null,
        note: draft?.note ?? null,
        // Retenue de garantie (lot 114) : éteinte par défaut.
        retention:
          draft?.retention_mode === "retenue" && draft.retention_percent
            ? { mode: "retenue", percent: draft.retention_percent }
            : draft?.retention_mode === "caution"
              ? { mode: "caution" }
              : null,
      },
      pastQuotes,
      // Modèles de devis : patron seul (ADR 0466), chargés à l'ouverture du tiroir.
      templates: patron,
    },
  };
}
