"use server";

import {
  type LibraryQuoteLine,
  RETENTION_MAX_PERCENT,
  RETENTION_MIN_PERCENT,
  parisToday,
  parseLineOrigin,
  quoteStartDateError,
  quoteValidityError,
  workQuoteLines,
} from "@menao/core";
import {
  messages,
  quoteLinesSchema,
  quoteTemplateNameSchema,
  quoteTermsSchema,
  sendQuoteSchema,
  voiceDraftLines,
  type QuoteLineInput,
} from "@menao/validation";
import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { VoiceSession } from "@/components/assistant/voice-call";
import { fr } from "@/i18n/fr";
import { checkbox, text, type FormState } from "@/lib/auth/form";
import { loadLibrary, quoteLineCosts } from "./library";
import { editorLine } from "./quote-lines";
import { requireArtisan } from "./requests";
import { requireTeamPermission } from "./space";

export type SaveQuoteResult = { ok: true } | { ok: false; error: string };

const lineCosts = z
  .array(
    z.object({
      unitCostCents: z.number().int().min(0).max(100_000_000).nullable(),
      workId: z.uuid().nullable(),
      // Origine de la ligne du brouillon (F-235, ADR 0433), contrôlée champ par champ.
      origin: z
        .unknown()
        .optional()
        .transform((value) => parseLineOrigin(value)),
    }),
  )
  .max(200);

/** Retenue de garantie du devis (lot 114, F-299) : aucune, retenue de 1 à 5 %, ou caution. */
const quoteRetentionSchema = z
  .discriminatedUnion("mode", [
    z.object({
      mode: z.literal("retenue"),
      percent: z.number().int().min(RETENTION_MIN_PERCENT).max(RETENTION_MAX_PERCENT),
    }),
    z.object({ mode: z.literal("caution") }),
  ])
  .nullable();

/**
 * F-19 « Enregistrer » : remplace les lignes du brouillon ; totaux calculés en base. `costs` :
 * coût unitaire privé de chaque ligne (bibliothèque d'ouvrages, ADR 0294) et son origine (brouillon
 * préparé par MENAO, ADR 0433), dans le même ordre ; enregistrés à part, jamais lisibles par le
 * client.
 */
export async function saveQuoteDraft(
  chantierId: string,
  lines: unknown,
  costs?: unknown,
  terms?: unknown,
  retention?: unknown,
): Promise<SaveQuoteResult> {
  if (!z.uuid().safeParse(chantierId).success) return { ok: false, error: fr.errors.generic };
  const parsed = quoteLinesSchema.safeParse(lines);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? fr.errors.generic };
  const parsedCosts = costs === undefined ? null : lineCosts.safeParse(costs);
  // Remise et note du devis (lot 111) : absentes = inchangées (anciens écrans, appli).
  const parsedTerms = terms === undefined ? null : quoteTermsSchema.safeParse(terms);
  if (parsedTerms && !parsedTerms.success)
    return { ok: false, error: parsedTerms.error.issues[0]?.message ?? fr.errors.generic };
  // Retenue de garantie (lot 114) : absente = inchangée, null = retirée.
  const parsedRetention =
    retention === undefined ? null : quoteRetentionSchema.safeParse(retention);
  if (parsedRetention && !parsedRetention.success)
    return { ok: false, error: fr.pro.quote.retention.invalid };
  const { supabase } = await requireArtisan();
  const { data: quoteId, error } = await supabase.rpc("artisan_save_quote_draft", {
    p_chantier_id: chantierId,
    p_lines: parsed.data,
  });
  if (error)
    return { ok: false, error: error.code === "22023" ? error.message : fr.errors.generic };
  if (quoteId && parsedCosts?.success) {
    await supabase.rpc("artisan_save_quote_costs", {
      p_quote_id: quoteId,
      p_costs: parsedCosts.data.map((c, i) => ({ position: i + 1, ...c })),
    });
  }
  if (quoteId && parsedTerms?.success) {
    const { error: termsError } = await supabase.rpc("artisan_set_quote_terms", {
      p_quote_id: quoteId,
      // Le générateur de types écrit ces arguments sans null : la base les accepte nuls.
      p_discount_percent_bp: parsedTerms.data.discountPercentBp as number,
      p_discount_amount_cents: parsedTerms.data.discountAmountCents as number,
      p_note: (parsedTerms.data.note ?? null) as string,
    });
    if (termsError)
      return {
        ok: false,
        error: termsError.code === "22023" ? termsError.message : fr.errors.generic,
      };
  }
  if (quoteId && parsedRetention?.success) {
    const value = parsedRetention.data;
    const { error: retentionError } = await supabase.rpc("artisan_set_quote_retention", {
      p_quote_id: quoteId,
      // Arguments nuls acceptés par la base (aucune retenue) : le générateur les écrit sans null.
      p_mode: (value?.mode ?? null) as string,
      p_percent: (value?.mode === "retenue" ? value.percent : null) as number,
    });
    if (retentionError)
      return {
        ok: false,
        error: retentionError.code === "22023" ? retentionError.message : fr.errors.generic,
      };
  }
  revalidatePath("/pro", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Modèles de devis et reprise d'un ancien devis (lot 111, F-284)
// ---------------------------------------------------------------------------

/** Ligne reprise d'un modèle ou d'un ancien devis : ligne de l'éditeur et son coût privé. */
export type ReusableLine = QuoteLineInput & {
  unitCostCents: number | null;
  workId: string | null;
};

export type QuoteTemplate = {
  id: string;
  name: string;
  lines: ReusableLine[];
  discountPercentBp: number | null;
  note: string | null;
};

export type PastQuoteSummary = {
  id: string;
  numero: string | null;
  title: string;
  totalTtcCents: number;
  sentOn: string | null;
};

const reusableLines = z.array(
  z.looseObject({
    unitCostCents: z.number().int().min(0).max(100_000_000).nullable().catch(null),
    workId: z.uuid().nullable().catch(null),
  }),
);

/** Lignes d'un modèle relues : une ligne invalide est écartée (jamais d'erreur à l'ouverture). */
function templateLines(value: unknown): ReusableLine[] {
  const rows = reusableLines.safeParse(value);
  if (!rows.success) return [];
  return rows.data.flatMap((row) => {
    const line = quoteLinesSchema.element.safeParse(row);
    return line.success
      ? [{ ...line.data, unitCostCents: row.unitCostCents, workId: row.workId }]
      : [];
  });
}

/** « Modèles » et « Reprendre un ancien devis » : modèles du patron, derniers devis envoyés. */
export async function loadQuoteSources(): Promise<{
  templates: QuoteTemplate[];
  quotes: PastQuoteSummary[];
}> {
  const { supabase } = await requireTeamPermission("money");
  const [{ data: templates }, { data: quotes }] = await Promise.all([
    supabase
      .from("quote_templates")
      .select("id, name, lines, discount_percent_bp, note")
      .order("updated_at", { ascending: false }),
    supabase
      .from("quotes")
      .select("id, numero, total_ttc_cents, sent_at, chantiers(title)")
      .neq("status", "brouillon")
      .not("sent_at", "is", null)
      .order("sent_at", { ascending: false })
      .limit(12),
  ]);
  return {
    templates: (templates ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      lines: templateLines(t.lines),
      discountPercentBp: t.discount_percent_bp,
      note: t.note,
    })),
    quotes: (quotes ?? []).map((q) => ({
      id: q.id,
      numero: q.numero,
      title: q.chantiers?.title ?? "",
      totalTtcCents: q.total_ttc_cents,
      sentOn: q.sent_at?.slice(0, 10) ?? null,
    })),
  };
}

/** Lignes d'un ancien devis (parties, options et coûts compris), à ajouter au brouillon. */
export async function quoteLinesToReuse(quoteId: string): Promise<ReusableLine[]> {
  if (!z.uuid().safeParse(quoteId).success) return [];
  const { supabase } = await requireTeamPermission("money");
  const [{ data: lines }, costs] = await Promise.all([
    supabase
      .from("quote_lines")
      .select(
        "position, type, designation, description, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, section, is_option, unit_label",
      )
      .eq("quote_id", quoteId)
      .order("position"),
    quoteLineCosts(supabase, quoteId),
  ]);
  return (lines ?? []).map((l) => ({
    ...editorLine(l),
    unitCostCents: costs.get(l.position)?.unitCostCents ?? null,
    workId: costs.get(l.position)?.workId ?? null,
  }));
}

/** « Enregistrer comme modèle » (patron) : même nom = modèle remplacé. */
export async function saveQuoteTemplate(input: {
  name: string;
  lines: unknown;
  discountPercentBp: number | null;
  note: string | null;
}): Promise<SaveQuoteResult> {
  const name = quoteTemplateNameSchema.safeParse(input.name);
  if (!name.success) return { ok: false, error: name.error.issues[0]?.message ?? "" };
  const lines = templateLines(input.lines);
  if (lines.length === 0) return { ok: false, error: fr.pro.quote.elite.templateEmpty };
  const terms = quoteTermsSchema.safeParse({
    discountPercentBp: input.discountPercentBp,
    discountAmountCents: null,
    note: input.note,
  });
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_save_quote_template", {
    p_name: name.data,
    p_lines: lines,
    ...(terms.success && terms.data.discountPercentBp
      ? { p_discount_percent_bp: terms.data.discountPercentBp }
      : {}),
    ...(terms.success && terms.data.note ? { p_note: terms.data.note } : {}),
  });
  if (error)
    return {
      ok: false,
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
    };
  return { ok: true };
}

export async function deleteQuoteTemplate(id: string): Promise<SaveQuoteResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_delete_quote_template", { p_id: id });
  return error ? { ok: false, error: fr.errors.generic } : { ok: true };
}

export type LibrarySearchResult = {
  workId: string;
  designation: string;
  unit: string;
  priceCents: number;
  markupBp: number | null;
  detailed: boolean;
  /** Éléments de la composition (0 : ouvrage repris d'un ancien devis). */
  components: number;
  vatRateBp: number;
  lines: LibraryQuoteLine[];
};

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * « Rechercher l'article » (ADR 0294) : d'abord les ouvrages de la bibliothèque, avec leur prix,
 * leur marge et leurs lignes de devis (coût privé compris). Patron et chef d'équipe.
 */
export async function searchLibraryWorks(query: string): Promise<LibrarySearchResult[]> {
  const { supabase } = await requireTeamPermission("money");
  const library = await loadLibrary(supabase, { seed: false });
  const words = plain(query.slice(0, 100)).split(/\s+/).filter(Boolean);
  const labels = {
    supplies: fr.pro.quote.library.suppliesSuffix,
    labor: fr.pro.quote.library.laborSuffix,
  };
  return library.works
    .filter((w) => words.every((word) => plain(w.designation).includes(word)))
    .flatMap((w) => {
      const lines = workQuoteLines(
        {
          id: w.id,
          designation: w.designation,
          description: w.description,
          unit: w.unit,
          lineType: w.line_type,
          vatRateBp: w.vat_rate_bp,
          detailed: w.detailed,
        },
        w.pricing,
        labels,
      );
      return lines.length && w.pricing.priceCents !== null
        ? [
            {
              workId: w.id,
              designation: w.designation,
              unit: w.unit,
              priceCents: w.pricing.priceCents,
              markupBp: w.pricing.markupBp,
              detailed: lines.length > 1,
              components: w.components.length,
              vatRateBp: w.vat_rate_bp,
              lines,
            },
          ]
        : [];
    })
    .slice(0, 6);
}

// ---------------------------------------------------------------------------
// Brouillon préparé dès l'acceptation (F-235, ADR 0433)
// ---------------------------------------------------------------------------

/** « Réessayer » ou « Préparer le brouillon » : la préparation repart (cinq au plus). */
export async function prepareQuoteDraft(requestId: string): Promise<SaveQuoteResult> {
  if (!z.uuid().safeParse(requestId).success) return { ok: false, error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_prepare_quote_draft", {
    p_request_id: requestId,
  });
  if (error) {
    return {
      ok: false,
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
    };
  }
  return { ok: true };
}

/** Brouillon repris dans le devis enregistré, ou écarté (« Devis vide », « Tout effacer »). */
/**
 * Devis expiré (F-236, ADR 0434) : nouvelle version en brouillon, mêmes lignes ; le chantier
 * repasse en préparation du devis. L'envoi suit le parcours habituel (numéro « -v2 »).
 */
export async function renewQuote(
  quoteId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!z.uuid().safeParse(quoteId).success) return { ok: false, error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_renew_quote", { p_quote_id: quoteId });
  if (error) {
    return { ok: false, error: error.code === "22023" ? error.message : fr.errors.generic };
  }
  revalidatePath("/pro", "layout");
  return { ok: true };
}

export async function settleQuoteDraft(requestId: string): Promise<void> {
  if (!z.uuid().safeParse(requestId).success) return;
  const { supabase } = await requireArtisan();
  await supabase.rpc("artisan_settle_quote_draft", { p_request_id: requestId });
}

// ---------------------------------------------------------------------------
// Devis en conversation avec Manon (F-85, ADR 0234)
// ---------------------------------------------------------------------------

/** Appel avec Manon pour ce devis : jeton, contexte du chantier et assistante (voice-session). */
export async function prepareQuoteCall(chantierId: string): Promise<VoiceSession> {
  const t = fr.pro.quote.conversation;
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { data, error } = await supabase.functions.invoke("voice-session", {
    method: "POST",
    body: { usage: "devis", chantierId },
  });
  if (
    !error &&
    data?.status === "ok" &&
    typeof data.assistantId === "string" &&
    data.variables &&
    typeof data.variables === "object"
  ) {
    return {
      variables: data.variables as Record<string, string>,
      assistantId: data.assistantId,
    };
  }
  let status: string | undefined;
  try {
    const body = (await (error as { context?: Response } | null)?.context?.json?.()) as
      { status?: string } | undefined;
    status = body?.status;
  } catch {
    status = undefined;
  }
  return { error: t.errors[status ?? ""] ?? t.errors.generic ?? fr.errors.generic };
}

/** Lignes enregistrées par Manon pendant cet appel : elles font foi à la fin de l'appel. */
export async function voiceQuoteDraftForCall(
  chantierId: string,
  callId: string,
): Promise<QuoteLineInput[]> {
  if (!z.uuid().safeParse(chantierId).success || !callId || callId.length > 100) return [];
  const { supabase } = await requireArtisan();
  const { data } = await supabase
    .from("voice_quote_drafts")
    .select("lines")
    .eq("chantier_id", chantierId)
    .eq("call_id", callId)
    .maybeSingle();
  return voiceDraftLines(data?.lines);
}

/** Brouillons de Manon repris dans le devis enregistré, ou écartés par l'artisan. */
export async function settleVoiceQuoteDrafts(chantierId: string): Promise<void> {
  if (!z.uuid().safeParse(chantierId).success) return;
  const { supabase } = await requireArtisan();
  await supabase.rpc("settle_voice_quote_drafts", { p_chantier_id: chantierId });
}

export type PreviousLine = {
  type: "materiel" | "main_oeuvre" | "autre";
  designation: string;
  description: string | null;
  unit: string;
  unitPriceHtCents: number;
  vatRateBp: number;
};

/** « Rechercher l'article » : lignes déjà saisies par l'artisan (catalogue personnel, D10). */
export async function searchPreviousLines(query: string): Promise<PreviousLine[]> {
  const { supabase } = await requireArtisan();
  const { data } = await supabase.rpc("artisan_previous_lines", { p_query: query.slice(0, 100) });
  return (data ?? []).map((l) => ({
    type: l.type,
    designation: l.designation,
    description: l.description,
    unit: l.unit,
    unitPriceHtCents: l.unit_price_ht_cents,
    vatRateBp: l.vat_rate_bp,
  }));
}

/** « Sauvegarder cet enregistrement » (F-19) : le texte de la dictée, pour générer plus tard. */
export async function saveDictation(
  chantierId: string,
  transcript: string,
): Promise<SaveQuoteResult> {
  if (!z.uuid().safeParse(chantierId).success) return { ok: false, error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_save_dictation", {
    p_chantier_id: chantierId,
    p_transcript: transcript.slice(0, 5000),
  });
  if (error)
    return { ok: false, error: error.code === "22023" ? error.message : fr.errors.generic };
  return { ok: true };
}

export async function deleteDictation(chantierId: string): Promise<void> {
  if (!z.uuid().safeParse(chantierId).success) return;
  const { supabase } = await requireArtisan();
  await supabase.rpc("artisan_delete_dictation", { p_chantier_id: chantierId });
}

const START_DATE_ERRORS = {
  invalide: messages.startDateRequired,
  passee: messages.startDatePast,
  trop_loin: messages.startDateTooFar,
} as const;

/**
 * F-21 « Envoyer le devis » : modalités contrôlées (Zod, @menao/core), puis la base attribue le
 * numéro et fige le devis. Le PDF envoyé est produit aussitôt, pour être conservé tel quel.
 */
export async function sendQuote(
  quoteId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(quoteId).success) return { error: fr.errors.generic };
  const values = {
    schedule: text(formData, "schedule") ?? "",
    depositPercent: text(formData, "depositPercent") ?? "",
    startDate: text(formData, "startDate") ?? "",
    durationDays: text(formData, "durationDays") ?? "",
    validUntil: text(formData, "validUntil") ?? "",
  };
  const parsed = sendQuoteSchema.safeParse({
    ...values,
    validUntil: values.validUntil || undefined,
    startPercent: text(formData, "startPercent") ?? undefined,
    saveDefault: checkbox(formData, "saveDefault"),
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const dateError = quoteStartDateError(parsed.data.startDate, parisToday());
  if (dateError) return { fieldErrors: { startDate: [START_DATE_ERRORS[dateError]] }, values };
  const { validUntil } = parsed.data;
  if (validUntil && quoteValidityError(validUntil, parisToday())) {
    return { fieldErrors: { validUntil: [messages.validUntilInvalid] }, values };
  }

  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_send_quote", {
    p_quote_id: quoteId,
    p_deposit_percent: parsed.data.depositPercent,
    p_start_date: parsed.data.startDate,
    p_duration_days: parsed.data.durationDays,
    p_save_default: parsed.data.saveDefault,
    p_start_percent: parsed.data.startPercent,
    ...(validUntil ? { p_valid_until: validUntil } : {}),
  });
  if (error) {
    return { error: error.code === "22023" ? error.message : fr.errors.generic, values };
  }
  await supabase.functions.invoke("generate-pdf", { body: { quoteId } });
  revalidatePath("/pro", "layout");
  redirect(`/pro/devis?onglet=envoyes&envoye=${quoteId}` as Route);
}
