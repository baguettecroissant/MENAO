import {
  belowMarginAlert,
  chantierRecapSummary,
  type DictationLanguage,
  isDictationLanguage,
  exampleMoneyOverview,
  lineCostCents,
  parseAiAgents,
  parseMoneyOverview,
  quoteMargin,
  parisToday,
  refreshLineCosts,
  retentionOf,
  quoteStartDateError,
  quoteValidityError,
  type MoneyOverview,
  type PaymentKind,
  type QuoteRetention,
  VOICE_MAX_LINES,
  type VoiceExistingLine,
  type VoiceLine,
} from "@menao/core";
import {
  quoteDocumentModel,
  quotePdfData,
  type QuoteDocument,
  type QuoteDocumentModel,
  type QuotePdfData,
} from "@menao/documents";
import {
  messages,
  parseArtisanChantierDetail,
  quoteLinesSchema,
  quoteTermsSchema,
  voiceDraftLines,
  type QuoteLineInput,
} from "@menao/validation";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { fr } from "@/i18n/fr";
import { examplesActive } from "./examples";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";
import { isExampleId } from "@menao/core";
import { exampleQuoteDraft } from "./example-data";
import { loadLibrary, loadQuoteCosts, type LineCost } from "./library";
import { pendingDraftLines } from "./quote-draft";

/** Erreur SQL : message des règles métier (code 22023), sinon message générique. */
const sqlError = (error: { code?: string; message: string }) =>
  error.code === "22023" ? error.message : fr.errors.generic;

async function artisanRow() {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const { data } = await supabase
    .from("artisans")
    .select("id, assujetti_tva, default_deposit_percent, default_start_percent, logo_path")
    .eq("id", await myArtisanKey())
    .maybeSingle();
  return data;
}

export type QuoteDraft = {
  lines: QuoteLineInput[];
  /** Rendez-vous planifié (bandeau « Envoyer un devis »). */
  appointmentAt: string | null;
  /** Un brouillon existe déjà en base. */
  saved: boolean;
  assujettiTva: boolean;
  /** « Dicter avec Manon » inclus dans la formule (ADR 0234, 0235). */
  conversation: boolean;
  /** Lignes d'un appel précédent avec Manon, pas encore reprises ni écartées. */
  voiceDraft: QuoteLineInput[] | null;
  /** En-tête du devis : titre du chantier et « Marc Fabre, Nice » (null si inconnus). */
  chantierTitle: string | null;
  clientLine: string | null;
  /** Aucun logo sur les documents : rappelé sous le devis (ADR 0300). */
  logoMissing: boolean;
  /** Acompte de l'échéancier par défaut (%), pour l'acompte prévu dans les totaux. */
  defaultDeposit: number;
  /** Coût privé de chaque ligne, dans l'ordre (bibliothèque d'ouvrages, ADR 0294). */
  costs?: (LineCost | null)[];
  /** Seuil d'alerte de marge réglé par l'entreprise (null : pas d'alerte). */
  marginAlertBp?: number | null;
  /** Demande du chantier : son brouillon préparé par MENAO (F-235, ADR 0433). */
  requestId?: string | null;
  /** L'éditeur s'ouvre sur le brouillon de MENAO (pas encore de devis enregistré). */
  fromAutoDraft?: boolean;
  /** Brouillon de MENAO arrivé alors qu'un devis est déjà enregistré : à ajouter ou écarter. */
  autoDraft?: { lines: QuoteLineInput[]; costs: LineCost[] } | null;
  /** TVA proposée par « Mes réglages de devis » (F-236) ; null : aucun taux proposé. */
  proposedVatBp?: number | null;
  /** Remise et note du brouillon (lot 111). */
  terms?: QuoteTerms;
};

/** Remise et note du devis (lot 111), retenue de garantie (lot 114), comme sur le site. */
export type QuoteTerms = {
  discountPercentBp: number | null;
  discountAmountCents: number | null;
  note: string | null;
  /** Absente : inchangée ; null : sans retenue (ADR 0492). */
  retention?: QuoteRetention;
};

/**
 * Ce qu'un devis enregistre, champs dans un ordre fixe : deux lectures, ou une lecture et l'écran,
 * se comparent d'un coup (F-377).
 */
export function quoteContent(lines: readonly QuoteLineInput[], terms?: QuoteTerms | null): string {
  return JSON.stringify([
    lines.map((l) => [
      l.type,
      l.designation.trim(),
      l.description?.trim() ?? "",
      l.quantityMilli,
      l.unit,
      l.unitPriceHtCents,
      l.vatRateBp,
      l.section?.trim() || null,
      Boolean(l.isOption),
      l.unitLabel?.trim() || null,
    ]),
    terms?.discountPercentBp ?? null,
    terms?.discountAmountCents ?? null,
    terms?.note?.trim() || null,
    terms?.retention ?? null,
  ]);
}

/** Ligne enregistrée → ligne de l'éditeur ; partie, option et unité libre seulement si utiles. */
export function editorLine(l: {
  type: QuoteLineInput["type"];
  designation: string;
  description: string | null;
  quantity_milli: number;
  unit: QuoteLineInput["unit"];
  unit_price_ht_cents: number;
  vat_rate_bp: number;
  section: string | null;
  is_option: boolean;
  unit_label: string | null;
}): QuoteLineInput {
  return {
    type: l.type,
    designation: l.designation,
    description: l.description ?? "",
    quantityMilli: l.quantity_milli,
    unit: l.unit,
    unitPriceHtCents: l.unit_price_ht_cents,
    vatRateBp: l.vat_rate_bp,
    ...(l.section ? { section: l.section } : {}),
    ...(l.is_option ? { isOption: true } : {}),
    ...(l.unit_label ? { unitLabel: l.unit_label } : {}),
  };
}

/** « Marc Fabre, Cagnes-sur-Mer » à partir du détail du chantier. */
export function quoteClientLine(detail: {
  client: { first_name: string | null; last_name: string | null };
  ville_nom: string | null;
}): string | null {
  const name = [detail.client.first_name, detail.client.last_name].filter(Boolean).join(" ");
  return [name, detail.ville_nom].filter(Boolean).join(", ") || null;
}

/** Brouillon du devis du chantier (F-19), comme sur le site : lignes dans l'ordre. */
export async function loadQuoteDraft(chantierId: string): Promise<QuoteDraft | null> {
  if (isExampleId(chantierId)) return exampleQuoteDraft(chantierId);
  const [
    { data: draft, error },
    artisan,
    { data: appointment },
    { data: agents },
    { data: voiceDraft },
    { data: detail },
  ] = await Promise.all([
    supabase
      .from("quotes")
      .select(
        "id, discount_percent_bp, discount_amount_cents, note, retention_mode, retention_percent, quote_lines(position, type, designation, description, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, section, is_option, unit_label)",
      )
      .eq("chantier_id", chantierId)
      .eq("status", "brouillon")
      .maybeSingle(),
    artisanRow(),
    supabase
      .from("appointments")
      .select("starts_at")
      .eq("chantier_id", chantierId)
      .eq("status", "planifie")
      .maybeSingle(),
    supabase.rpc("my_ai_agents"),
    supabase
      .from("voice_quote_drafts")
      .select("lines")
      .eq("chantier_id", chantierId)
      .is("settled_at", null)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.rpc("artisan_chantier_detail", { p_chantier_id: chantierId }),
  ]);
  if (error || !artisan) return null;
  const pending = voiceDraftLines(voiceDraft?.lines);
  const chantier = parseArtisanChantierDetail(detail);
  const sorted = [...(draft?.quote_lines ?? [])].sort((a, b) => a.position - b.position);
  const [{ costs, alertBp }, auto, { data: presentation }] = await Promise.all([
    loadQuoteCosts(
      draft?.id ?? null,
      sorted.map((l) => l.position),
    ),
    chantier ? pendingDraftLines(chantier.id) : Promise.resolve(null),
    supabase
      .from("artisan_pricing_settings")
      .select("default_vat_bp")
      .eq("artisan_id", artisan.id)
      .maybeSingle(),
  ]);
  const autoLines = auto?.map(({ unitCostCents, workId, origin, ...line }) => ({
    line: line as QuoteLineInput,
    cost: { unitCostCents, workId, origin },
  }));
  const fromAutoDraft = !draft && Boolean(autoLines?.length);
  // Coût à jour des lignes reprises de la bibliothèque (F-265, point 45) : un coût ajouté à
  // l'ouvrage depuis vaut aussi pour la ligne déjà au devis ; enregistré aussitôt.
  let savedCosts = costs;
  if (draft && costs.some((c) => c?.workId)) {
    const library = await loadLibrary();
    const refreshed = refreshLineCosts(
      sorted,
      costs,
      new Map((library?.works ?? []).map((w) => [w.id, w.lines])),
    );
    if (refreshed.changed) {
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
  return {
    appointmentAt: appointment?.starts_at ?? null,
    costs: fromAutoDraft ? autoLines?.map((a) => a.cost) : savedCosts,
    marginAlertBp: alertBp,
    lines: fromAutoDraft ? (autoLines ?? []).map((a) => a.line) : sorted.map(editorLine),
    requestId: chantier?.id ?? null,
    fromAutoDraft,
    autoDraft:
      draft && autoLines?.length
        ? { lines: autoLines.map((a) => a.line), costs: autoLines.map((a) => a.cost) }
        : null,
    saved: Boolean(draft),
    assujettiTva: artisan.assujetti_tva ?? true,
    conversation: parseAiAgents(agents).agents.conversationalQuote,
    voiceDraft: pending.length ? pending : null,
    chantierTitle: chantier?.chantier.title ?? null,
    clientLine: chantier ? quoteClientLine(chantier) : null,
    logoMissing: !artisan.logo_path,
    defaultDeposit: artisan.default_deposit_percent,
    proposedVatBp: presentation?.default_vat_bp ?? null,
    terms: {
      discountPercentBp: draft?.discount_percent_bp ?? null,
      discountAmountCents: draft?.discount_amount_cents ?? null,
      note: draft?.note ?? null,
      retention:
        draft?.retention_mode === "caution"
          ? { mode: "caution" }
          : draft?.retention_mode === "retenue" && draft.retention_percent
            ? { mode: "retenue", percent: draft.retention_percent }
            : null,
    },
  };
}

// ---------------------------------------------------------------------------
// Devis avec Manon (ADR 0235)
// ---------------------------------------------------------------------------

/** Session de l'artisan, passée à la page intégrée de l'appel (jamais dans l'adresse). */
export async function voiceSessionToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Lignes enregistrées par Manon pendant cet appel : elles font foi à la fin de l'appel. */
export async function voiceQuoteDraftForCall(
  chantierId: string,
  callId: string,
): Promise<QuoteLineInput[]> {
  if (!callId || callId.length > 100) return [];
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
  await supabase.rpc("settle_voice_quote_drafts", { p_chantier_id: chantierId });
}

/**
 * F-19 « Enregistrer » : remplace les lignes du brouillon ; les totaux sont calculés en base.
 * `costs` : coût privé de chaque ligne (ADR 0294), enregistré à part, jamais lu par le client.
 */
export async function saveQuoteDraft(
  chantierId: string,
  lines: QuoteLineInput[],
  costs?: LineCost[],
  terms?: QuoteTerms,
): Promise<string | null> {
  const parsed = quoteLinesSchema.safeParse(lines);
  if (!parsed.success) return parsed.error.issues[0]?.message ?? fr.errors.generic;
  const { data: quoteId, error } = await supabase.rpc("artisan_save_quote_draft", {
    p_chantier_id: chantierId,
    p_lines: parsed.data,
  });
  if (error) return sqlError(error);
  if (quoteId && costs) {
    const { error: costsError } = await supabase.rpc("artisan_save_quote_costs", {
      p_quote_id: quoteId,
      p_costs: costs.map((c, i) => ({ position: i + 1, ...c })),
    });
    // Sans l'origine « À chiffrer », une ligne à 0 € ne retiendrait plus l'envoi : le devis n'est
    // pas « Enregistré », il le sera à la prochaine tentative (connexion coupée entre les deux).
    if (costsError) return sqlError(costsError);
  }
  // Remise et note (lot 111) : absentes = inchangées.
  if (quoteId && terms) {
    const parsedTerms = quoteTermsSchema.safeParse(terms);
    if (!parsedTerms.success) return parsedTerms.error.issues[0]?.message ?? fr.errors.generic;
    const { error: termsError } = await supabase.rpc("artisan_set_quote_terms", {
      p_quote_id: quoteId,
      // Le générateur de types écrit ces arguments sans null : la base les accepte nuls.
      p_discount_percent_bp: parsedTerms.data.discountPercentBp as number,
      p_discount_amount_cents: parsedTerms.data.discountAmountCents as number,
      p_note: (parsedTerms.data.note ?? null) as string,
    });
    if (termsError) return sqlError(termsError);
  }
  // Retenue de garantie (lot 114) : absente = inchangée.
  if (quoteId && terms && terms.retention !== undefined) {
    const { error: retentionError } = await supabase.rpc("artisan_set_quote_retention", {
      p_quote_id: quoteId,
      // Le générateur de types écrit ces arguments sans null : la base les accepte nuls.
      p_mode: (terms.retention?.mode ?? null) as string,
      p_percent: (terms.retention?.mode === "retenue" ? terms.retention.percent : null) as number,
    });
    if (retentionError) return sqlError(retentionError);
  }
  return null;
}

/** Texte d'une dictée sauvegardée pour ce chantier (F-19), comme sur le site (RLS : l'artisan). */
export async function loadSavedDictation(chantierId: string): Promise<string | null> {
  if (isExampleId(chantierId)) return null;
  const { data } = await supabase
    .from("quote_dictations")
    .select("transcript")
    .eq("chantier_id", chantierId)
    .maybeSingle();
  return data?.transcript ?? null;
}

/** « Sauvegarder cet enregistrement » (F-19) : le texte de la dictée, pour générer plus tard. */
export async function saveDictation(
  chantierId: string,
  transcript: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_save_dictation", {
    p_chantier_id: chantierId,
    p_transcript: transcript.slice(0, 5000),
  });
  return error ? sqlError(error) : null;
}

/** Dictée appliquée ou vidée : plus rien à reprendre à la prochaine ouverture. */
export async function deleteDictation(chantierId: string): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_delete_dictation", { p_chantier_id: chantierId });
  return error ? sqlError(error) : null;
}

/**
 * Dictée intelligente (F-19) : le texte dicté devient des lignes proposées par quote-from-voice,
 * à vérifier avant d'enregistrer.
 */
export async function linesFromDictation(
  chantierId: string,
  transcript: string,
  defaultVatBp: number,
  existing: readonly VoiceExistingLine[] = [],
  /** Avenant (F-295) : les lignes envoyées sont celles du devis signé. */
  context: "devis" | "avenant" = "devis",
): Promise<
  | {
      lines: VoiceLine[];
      /** Lignes du devis à retirer (F-292), index à partir de 0. */
      removes: number[];
      language: string | null;
      translation: string | null;
    }
  | { error: string }
> {
  const { data, error } = await supabase.functions.invoke<{
    status: string;
    lines?: VoiceLine[];
    removes?: number[];
    language?: string | null;
    translation?: string | null;
  }>("quote-from-voice", {
    body: {
      chantierId,
      transcript: transcript.slice(0, 5000),
      defaultVatBp,
      ...(context === "avenant" ? { context } : {}),
      // Lignes déjà au devis (F-265) : la dictée peut en modifier une.
      lines: existing.slice(0, VOICE_MAX_LINES).map((l) => ({
        designation: l.designation,
        quantityMilli: l.quantityMilli,
        unit: l.unit,
        unitPriceHtCents: l.unitPriceHtCents,
      })),
    },
  });
  const payload =
    error instanceof FunctionsHttpError
      ? ((await error.context.json().catch(() => null)) as typeof data)
      : error
        ? null
        : data;
  const t = fr.proQuote.dictation;
  const removes = (payload?.removes ?? []).filter((i) => Number.isInteger(i) && existing[i]);
  if (payload?.status === "ok" && (payload.lines?.length || removes.length)) {
    return {
      lines: payload.lines ?? [],
      removes,
      language: payload.language ?? null,
      translation: payload.translation ?? null,
    };
  }
  if (payload?.status === "empty" || payload?.status === "ok") return { error: t.empty };
  if (payload?.status === "rate_limited") return { error: t.rateLimited };
  return { error: t.unavailable };
}

export type QuoteSendContext = {
  quoteId: string;
  totalTtcCents: number;
  /** Retenue de garantie du devis (lot 114) : annoncée à part dans l'échéancier ; 0 sans. */
  retentionCents: number;
  defaultDeposit: number;
  /** Part par défaut payée au démarrage des travaux (F-146). */
  defaultStart: number;
  data: QuotePdfData;
  model: QuoteDocumentModel;
  /** Logo de l'entreprise sur l'aperçu, comme sur le site et chez le client (F-265, point 39). */
  logoUrl: string | null;
  /** Assurance décennale complète et non échue : exigée par la base à l'envoi (F-20). */
  insured: boolean;
  /** Rattachement au chantier (F-21) : client et rappel du chantier. */
  client: {
    firstName: string | null;
    name: string;
    email: string | null;
    phone: string | null;
    /** Client du carnet (ADR 0480) : il reçoit le devis par un lien, pas dans un espace MENAO. */
    mine: boolean;
  };
  /** « Marc Fabre, Nice », sous le titre du chantier. */
  clientLine: string | null;
  chantier: { title: string; summary: string | null };
  /** Rendez-vous planifié (bandeau « Envoyer un devis »). */
  appointmentAt: string | null;
  /** Marge sous le seuil fixé par l'artisan (ADR 0294) : taux et seuil, sinon null. */
  lowMargin: { markupBp: number; alertBp: number } | null;
  /** Dates des travaux de la version précédente (nouvelle version d'un devis), reprises à l'envoi. */
  previousDates: { startDate: string | null; durationDays: string | null };
};

/** Brouillon à prévisualiser puis envoyer (F-20, F-21) ; null s'il n'y a pas encore de ligne. */
/** Statuts où le devis est déjà parti : plus de brouillon à envoyer (F-263, point 54). */
const QUOTE_GONE = new Set([
  "devis_envoye",
  "devis_signe",
  "devis_refuse",
  "acompte_paye",
  "planifie",
  "en_cours",
  "travaux_termines",
  "reserves_a_lever",
  "receptionne",
  "cloture",
  "annule",
]);

/**
 * Brouillon à relire et envoyer ; « envoye » si le devis est déjà parti (envoyé depuis le site,
 * par exemple) : l'écran revient alors à la fiche plutôt qu'à un éditeur vide.
 */
export async function loadQuoteSendContext(
  chantierId: string,
): Promise<QuoteSendContext | "envoye" | null> {
  if (isExampleId(chantierId)) return null;
  const [{ data: draft }, artisan, { data: detail }] = await Promise.all([
    supabase
      .from("quotes")
      .select(
        "id, total_ttc_cents, supersedes_id, discount_ht_cents, retention_mode, retention_percent",
      )
      .eq("chantier_id", chantierId)
      .eq("status", "brouillon")
      .maybeSingle(),
    artisanRow(),
    supabase.rpc("artisan_chantier_detail", { p_chantier_id: chantierId }),
  ]);
  const c = parseArtisanChantierDetail(detail);
  if (!draft && c && QUOTE_GONE.has(c.chantier.status)) return "envoye";
  if (!draft || !artisan || !c) return null;
  const { data: document } = await supabase.rpc("quote_document", { p_quote_id: draft.id });
  if (!document) return null;
  const doc = document as unknown as QuoteDocument;
  const data = quotePdfData(doc);
  if (data.lines.length === 0) return null;
  // Logo de l'entreprise (ADR 0038) : le bucket décide de l'accès.
  const { data: logo } = doc.issuer.logo_path
    ? await supabase.storage.from("artisan-logos").createSignedUrl(doc.issuer.logo_path, 3600)
    : { data: null };
  const insurance = data.issuer.insurance;
  // Alerte avant l'envoi (ADR 0294) : seulement si l'artisan a fixé un seuil.
  const { data: lines } = await supabase
    .from("quote_lines")
    .select("position, quantity_milli, total_ht_cents, is_option")
    .eq("quote_id", draft.id)
    .order("position");
  const { costs, alertBp } = await loadQuoteCosts(
    draft.id,
    (lines ?? []).map((l) => l.position),
  );
  const margin = quoteMargin(
    (lines ?? []).map((l, i) => ({
      totalHtCents: l.total_ht_cents,
      costCents: lineCostCents(costs[i]?.unitCostCents ?? null, l.quantity_milli),
      isOption: l.is_option,
    })),
    draft.discount_ht_cents,
  );
  // Nouvelle version d'un devis : dates de la précédente, sauf une date de début déjà passée.
  const { data: previous } = draft.supersedes_id
    ? await supabase
        .from("quotes")
        .select("start_date, duration_days")
        .eq("id", draft.supersedes_id)
        .maybeSingle()
    : { data: null };
  const lowMargin =
    alertBp !== null && margin.markupBp !== null && belowMarginAlert(margin.markupBp, alertBp)
      ? { markupBp: margin.markupBp, alertBp }
      : null;
  return {
    quoteId: draft.id,
    lowMargin,
    totalTtcCents: draft.total_ttc_cents,
    retentionCents:
      draft.retention_mode === "retenue" && draft.retention_percent
        ? retentionOf(draft.total_ttc_cents, draft.retention_percent)
        : 0,
    defaultDeposit: artisan.default_deposit_percent,
    defaultStart: artisan.default_start_percent,
    data,
    model: quoteDocumentModel(data),
    logoUrl: logo?.signedUrl ?? null,
    // Activité non soumise à la décennale (audit du 31/10/2026) : rien à exiger.
    insured:
      data.issuer.insuranceExempt === true ||
      Boolean(insurance?.insurer && insurance.policy && insurance.coverage),
    client: {
      firstName: c.client.first_name,
      name: [c.client.first_name, c.client.last_name].filter(Boolean).join(" "),
      email: c.client.email,
      phone: c.client.phone,
      mine: c.origin === "client",
    },
    clientLine: quoteClientLine(c),
    chantier: {
      title: c.chantier.title,
      // Sans redire le titre (F-265, point 48).
      summary: chantierRecapSummary(c.chantier.title, c.summary),
    },
    appointmentAt: c.appointment?.status === "planifie" ? c.appointment.starts_at : null,
    previousDates: {
      startDate:
        previous?.start_date && !quoteStartDateError(previous.start_date, parisToday())
          ? previous.start_date
          : null,
      durationDays: previous?.duration_days ? String(previous.duration_days) : null,
    },
  };
}

export type SendQuoteInput = {
  depositPercent: number;
  /** Paiement au démarrage des travaux (F-146), 0 : aucun. */
  startPercent?: number;
  saveDefault: boolean;
  startDate: string;
  durationDays: number;
  /** Fin de validité choisie à l'envoi (F-236) ; absente : validité des réglages. */
  validUntil?: string;
  /** « J'ai vérifié ce devis », cochée à chaque envoi : la base garde la date (F-504). */
  verified: true;
};

/**
 * F-21 « Envoyer le devis » : modalités contrôlées, puis la base attribue le numéro et fige le
 * devis ; le PDF envoyé est produit aussitôt, pour être conservé tel quel. Renvoie l'erreur à
 * afficher sur la date, ou une erreur générale.
 */
export async function sendQuote(
  quoteId: string,
  input: SendQuoteInput,
): Promise<{ startDate: string } | { validUntil: string } | { error: string } | null> {
  if (input.validUntil && quoteValidityError(input.validUntil, parisToday())) {
    return { validUntil: messages.validUntilInvalid };
  }
  const dateError = quoteStartDateError(input.startDate, parisToday());
  if (dateError) {
    return {
      startDate:
        dateError === "passee"
          ? messages.startDatePast
          : dateError === "trop_loin"
            ? messages.startDateTooFar
            : messages.startDateRequired,
    };
  }
  const { error } = await supabase.rpc("artisan_send_quote", {
    p_quote_id: quoteId,
    p_deposit_percent: input.depositPercent,
    p_start_date: input.startDate,
    p_duration_days: input.durationDays,
    p_save_default: input.saveDefault,
    p_start_percent: input.startPercent ?? 0,
    p_verified: input.verified,
    ...(input.validUntil ? { p_valid_until: input.validUntil } : {}),
  });
  if (error) return { error: sqlError(error) };
  await supabase.functions.invoke("generate-pdf", { body: { quoteId } });
  return null;
}

// ---------------------------------------------------------------------------
// Suivi de l'argent (ADR 0237)
// ---------------------------------------------------------------------------

/** Suivi de l'artisan connecté ; null si illisible. */
export async function loadMoneyOverview(): Promise<MoneyOverview | null> {
  // Mode exemples (ADR 0364) : le suivi fictif du site, sur les chantiers d'exemple.
  if (examplesActive()) return exampleMoneyOverview();
  const { data, error } = await supabase.rpc("my_money_overview");
  return error ? null : parseMoneyOverview(data);
}

/** « Relancer le client » (ADR 0238) : message d'erreur, ou null si la relance est partie. */
export async function sendPaymentReminder(
  chantierId: string,
  kind: PaymentKind,
): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_send_payment_reminder", {
    p_chantier_id: chantierId,
    p_kind: kind,
  });
  if (!error) return null;
  return error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;
}

/** « Relances automatiques » (ADR 0238) : message d'erreur, ou null. */
export async function setAutoReminders(enabled: boolean): Promise<string | null> {
  const { error } = await supabase.rpc("set_payment_reminders_auto", { p_enabled: enabled });
  if (!error) return null;
  return error.code === "42501" ? error.message : fr.errors.generic;
}

/** Langue de la dictée réglée par l'entreprise (F-292) ; null : automatique. */
export async function loadDictationLanguage(): Promise<DictationLanguage | null> {
  const { data } = await supabase
    .from("artisan_pricing_settings")
    .select("dictation_language")
    .maybeSingle();
  return isDictationLanguage(data?.dictation_language) ? data.dictation_language : null;
}

/** Enregistre la langue de la dictée (null : automatique) ; false en cas d'échec. */
export async function saveDictationLanguage(language: DictationLanguage | null): Promise<boolean> {
  const { error } = await supabase.rpc("artisan_set_dictation_language", {
    p_language: language ?? "",
  });
  return !error;
}
