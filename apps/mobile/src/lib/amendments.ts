import {
  LEGAL_DOCUMENT_VERSIONS,
  QUOTE_LINE_TYPES,
  QUOTE_UNITS,
  isExampleId,
  type AmendmentDirection,
  type AmendmentLine,
  type QuoteLineType,
  type QuoteUnit,
  type SignedQuoteLine,
} from "@menao/core";
import {
  withdrawalDataFromQuote,
  withdrawalModel,
  type QuoteDocument,
  type WithdrawalModel,
} from "@menao/documents";
import type { Database, Json } from "@menao/db";
import { fr } from "@/i18n/fr";
import { functionError, sqlError, type Opened } from "./functions";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

/**
 * Avenants (lot 112 F1, F-295, ADR 0488) : un changement pendant les travaux, ajouté au devis
 * signé sans le modifier. Lecture filtrée par la base (patron, chef d'équipe pour ses brouillons,
 * particulier une fois envoyé) ; écritures par les fonctions SQL seulement. Les calculs viennent
 * de @menao/core (amendmentTotals), la base fait foi.
 */

export type AmendmentStatus = Database["public"]["Enums"]["amendment_status"];

export type AmendmentSummary = {
  id: string;
  number: number | null;
  status: AmendmentStatus;
  totalTtcCents: number;
  extraDays: number;
};

const num = (value: unknown) => (typeof value === "number" ? value : Number(value ?? 0));
const isDirection = (value: unknown): value is AmendmentDirection =>
  value === "plus" || value === "moins";
const isType = (value: unknown): value is QuoteLineType =>
  typeof value === "string" && (QUOTE_LINE_TYPES as readonly string[]).includes(value);
const isUnit = (value: unknown): value is QuoteUnit =>
  typeof value === "string" && (QUOTE_UNITS as readonly string[]).includes(value);

/** Avenants d'un chantier, du plus récent au plus ancien (ce que la base laisse lire). */
export async function loadChantierAmendments(chantierId: string): Promise<AmendmentSummary[]> {
  if (isExampleId(chantierId)) return [];
  const { data } = await supabase
    .from("quote_amendments")
    .select("id, number, status, total_ttc_cents, extra_days")
    .eq("chantier_id", chantierId)
    .order("created_at", { ascending: false });
  return (data ?? []).map((a) => ({
    id: a.id,
    number: a.number,
    status: a.status,
    totalTtcCents: num(a.total_ttc_cents),
    extraDays: a.extra_days,
  }));
}

export type AmendmentEditorData = {
  chantierId: string;
  chantierStatus: string;
  /** Avenant enregistré ; null pour un nouvel avenant. */
  amendment: {
    id: string;
    number: number | null;
    status: AmendmentStatus;
    transcript: string | null;
    transcriptLanguage: string | null;
    extraDays: number;
    lines: AmendmentLine[];
  } | null;
  quote: {
    id: string;
    numero: string | null;
    signedAt: string | null;
    totalTtcCents: number;
    lines: SignedQuoteLine[];
  };
  /** Devis signé + avenants déjà signés (hors celui-ci), TTC. */
  beforeTtcCents: number;
  assujettiTva: boolean;
};

const lineOf = (l: {
  direction: unknown;
  type: unknown;
  designation: string;
  description: string | null;
  quantity_milli: number;
  unit: unknown;
  unit_price_ht_cents: number;
  vat_rate_bp: number;
  quote_line_id?: string | null;
}): AmendmentLine | null =>
  isDirection(l.direction) && isType(l.type) && isUnit(l.unit)
    ? {
        direction: l.direction,
        type: l.type,
        designation: l.designation,
        description: l.description,
        quantityMilli: num(l.quantity_milli),
        unit: l.unit,
        unitPriceHtCents: num(l.unit_price_ht_cents),
        vatRateBp: num(l.vat_rate_bp),
        quoteLineId: l.quote_line_id ?? null,
      }
    : null;

/** Écran d'un avenant côté entreprise : devis signé et ses lignes, avenant éventuel. */
export async function loadAmendmentEditor(
  chantierId: string,
  amendmentId: string | null,
): Promise<AmendmentEditorData | null> {
  if (isExampleId(chantierId)) return null;
  const [{ data: chantier }, { data: quote }, { data: artisan }, amendment] = await Promise.all([
    supabase.from("chantiers").select("id, status").eq("id", chantierId).maybeSingle(),
    supabase
      .from("quotes")
      .select(
        "id, numero, signed_at, total_ttc_cents, quote_lines(id, position, type, designation, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp)",
      )
      .eq("chantier_id", chantierId)
      .eq("status", "signe")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("artisans")
      .select("assujetti_tva")
      .eq("id", await myArtisanKey())
      .maybeSingle(),
    amendmentId
      ? supabase
          .from("quote_amendments")
          .select(
            "id, quote_id, number, status, transcript, transcript_language, extra_days, quote_amendment_lines(position, direction, type, designation, description, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, quote_line_id)",
          )
          .eq("id", amendmentId)
          .eq("chantier_id", chantierId)
          .maybeSingle()
          .then((r) => r.data)
      : Promise.resolve(null),
  ]);
  if (!chantier || !quote || (amendmentId && !amendment)) return null;
  // Avenants déjà signés du devis (lisibles par le patron seulement).
  const { data: signed } = await supabase
    .from("quote_amendments")
    .select("id, total_ttc_cents")
    .eq("quote_id", amendment?.quote_id ?? quote.id)
    .eq("status", "signe");
  const signedTtc = (signed ?? [])
    .filter((a) => a.id !== amendmentId)
    .reduce((sum, a) => sum + num(a.total_ttc_cents), 0);
  const signedLines = [...(quote.quote_lines ?? [])]
    .sort((a, b) => a.position - b.position)
    .flatMap((l): SignedQuoteLine[] =>
      isType(l.type) && isUnit(l.unit)
        ? [
            {
              id: l.id,
              type: l.type,
              designation: l.designation,
              quantityMilli: num(l.quantity_milli),
              unit: l.unit,
              unitPriceHtCents: num(l.unit_price_ht_cents),
              vatRateBp: num(l.vat_rate_bp),
            },
          ]
        : [],
    );
  return {
    chantierId,
    chantierStatus: chantier.status,
    amendment: amendment
      ? {
          id: amendment.id,
          number: amendment.number,
          status: amendment.status,
          transcript: amendment.transcript,
          transcriptLanguage: amendment.transcript_language,
          extraDays: amendment.extra_days,
          lines: [...(amendment.quote_amendment_lines ?? [])]
            .sort((a, b) => a.position - b.position)
            .flatMap((l) => {
              const line = lineOf(l);
              return line ? [line] : [];
            }),
        }
      : null,
    quote: {
      id: quote.id,
      numero: quote.numero,
      signedAt: quote.signed_at,
      totalTtcCents: num(quote.total_ttc_cents),
      lines: signedLines,
    },
    beforeTtcCents: num(quote.total_ttc_cents) + signedTtc,
    assujettiTva: artisan?.assujetti_tva ?? true,
  };
}

/** Enregistre le brouillon (patron ou chef d'équipe) ; renvoie son identifiant. */
export async function saveAmendment(input: {
  id: string | null;
  chantierId: string;
  lines: readonly AmendmentLine[];
  extraDays: number;
  transcript: string | null;
  language: string | null;
}): Promise<{ id: string } | { error: string }> {
  const { data, error } = await supabase.rpc("artisan_save_amendment", {
    // Nouvel avenant : identifiant absent (la base le crée).
    p_id: input.id as string,
    p_chantier_id: input.chantierId,
    p_lines: input.lines.map((l) => ({
      direction: l.direction,
      type: l.type,
      designation: l.designation,
      description: l.description ?? null,
      quantityMilli: l.quantityMilli,
      unit: l.unit,
      unitPriceHtCents: l.unitPriceHtCents,
      vatRateBp: l.vatRateBp,
      quoteLineId: l.quoteLineId ?? null,
    })) as Json,
    p_extra_days: input.extraDays,
    ...(input.transcript ? { p_transcript: input.transcript.slice(0, 5000) } : {}),
    ...(input.language ? { p_language: input.language } : {}),
  });
  if (error || !data) return { error: error ? sqlError(error) : fr.errors.generic };
  return { id: data };
}

/** Envoi au client (patron) : numéro donné, document figé, client prévenu. */
export async function sendAmendment(id: string): Promise<{ number: number } | { error: string }> {
  const { data, error } = await supabase.rpc("artisan_send_amendment", { p_id: id });
  if (error) return { error: sqlError(error) };
  const number = (data as { number?: unknown } | null)?.number;
  return { number: typeof number === "number" ? number : 0 };
}

export async function deleteAmendment(id: string): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_delete_amendment", { p_id: id });
  return error ? sqlError(error) : null;
}

export async function cancelAmendment(id: string): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_cancel_amendment", { p_id: id });
  return error ? sqlError(error) : null;
}

/** Avenant reçu par le particulier (figé à l'envoi). */
export type ClientAmendment = {
  id: string;
  number: number | null;
  status: AmendmentStatus;
  totalTtcCents: number;
  extraDays: number;
  lines: AmendmentLine[];
  /** Devis signé (et avenants déjà signés) au moment de l'envoi, puis après l'avenant. */
  beforeTtcCents: number;
  afterTtcCents: number;
  quoteNumero: string | null;
};

type AmendmentDocumentJson = {
  amendment?: { lines?: Record<string, unknown>[] };
  quote?: { numero?: string | null };
  contract?: { before_ttc_cents?: unknown; after_ttc_cents?: unknown };
};

function documentLines(doc: AmendmentDocumentJson | null): AmendmentLine[] {
  return (doc?.amendment?.lines ?? []).flatMap((l) => {
    const line = lineOf({
      direction: l.direction,
      type: l.type,
      designation: typeof l.designation === "string" ? l.designation : "",
      description: typeof l.description === "string" ? l.description : null,
      quantity_milli: num(l.quantity_milli),
      unit: l.unit,
      unit_price_ht_cents: num(l.unit_price_ht_cents),
      vat_rate_bp: num(l.vat_rate_bp),
    });
    return line ? [line] : [];
  });
}

/** Avenants envoyés du chantier, côté particulier (RLS : jamais les brouillons). */
export async function loadClientAmendments(chantierId: string): Promise<ClientAmendment[]> {
  const { data } = await supabase
    .from("quote_amendments")
    .select("id, number, status, total_ttc_cents, extra_days, document")
    .eq("chantier_id", chantierId)
    .neq("status", "brouillon")
    .order("number", { ascending: false });
  return (data ?? []).map((a) => {
    const doc = a.document as AmendmentDocumentJson | null;
    const total = num(a.total_ttc_cents);
    const before = num(doc?.contract?.before_ttc_cents);
    return {
      id: a.id,
      number: a.number,
      status: a.status,
      totalTtcCents: total,
      extraDays: a.extra_days,
      lines: documentLines(doc),
      beforeTtcCents: before,
      afterTtcCents:
        doc?.contract?.after_ttc_cents !== undefined
          ? num(doc.contract.after_ttc_cents)
          : before + total,
      quoteNumero: doc?.quote?.numero ?? null,
    };
  });
}

export async function refuseAmendment(id: string): Promise<string | null> {
  const { error } = await supabase.rpc("particulier_refuse_amendment", { p_id: id });
  return error ? sqlError(error) : null;
}

/** Signature de l'avenant par le particulier, chez le prestataire, retour dans l'application. */
export async function startAmendmentSignature(amendmentId: string): Promise<Opened> {
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "signature-create",
    {
      body: {
        amendmentId,
        consents: {
          document: true,
          cgu_prestataire: true,
          versions: { confidentialite: LEGAL_DOCUMENT_VERSIONS.confidentialite },
        },
        app: true,
      },
    },
  );
  if (error || !data?.url) {
    return { error: await functionError(error, fr.quote.signature.unavailable) };
  }
  return { url: data.url };
}

/** Signature de l'avenant sur place, sur le téléphone du patron (comme le devis, ADR 0484). */
export type OnsiteAmendmentSetup = {
  amendmentId: string;
  chantierId: string;
  number: number | null;
  totalTtcCents: number;
  clientName: string;
  /** Particulier : contrat hors établissement, case de rétractation. */
  withdrawal: WithdrawalModel | null;
  retractation: boolean;
  needEmail: boolean;
  menao: boolean;
};

export async function loadOnsiteAmendment(
  amendmentId: string,
): Promise<OnsiteAmendmentSetup | null> {
  const { data: amendment } = await supabase
    .from("quote_amendments")
    .select(
      "id, chantier_id, quote_id, number, total_ttc_cents, chantiers(origin, clients(kind, email, first_name, last_name, company_name))",
    )
    .eq("id", amendmentId)
    .maybeSingle();
  if (!amendment) return null;
  const chantier = amendment.chantiers as {
    origin: string;
    clients: {
      kind: string;
      email: string | null;
      first_name: string | null;
      last_name: string | null;
      company_name: string | null;
    } | null;
  } | null;
  if (!chantier) return null;
  const { data: document } = await supabase.rpc("quote_document", {
    p_quote_id: amendment.quote_id,
  });
  const doc = document as unknown as QuoteDocument | null;
  const carnet = chantier.clients;
  const menao = chantier.origin !== "client";
  const retractation = !(chantier.origin === "client" && carnet?.kind === "pro");
  return {
    amendmentId,
    chantierId: amendment.chantier_id,
    number: amendment.number,
    totalTtcCents: num(amendment.total_ttc_cents),
    clientName:
      [carnet?.first_name ?? doc?.client.first_name, carnet?.last_name ?? doc?.client.last_name]
        .filter(Boolean)
        .join(" ") ||
      carnet?.company_name ||
      fr.proOnsiteSignature.yourClient,
    // TODO(legal) : délai de rétractation d'un avenant signé hors établissement, à faire valider.
    withdrawal: retractation && doc ? withdrawalModel(withdrawalDataFromQuote(doc)) : null,
    retractation,
    needEmail: !menao && !carnet?.email,
    menao,
  };
}

export async function startOnsiteAmendmentSignature(input: {
  amendmentId: string;
  consents: string[];
  email: string | null;
}): Promise<Opened> {
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "signature-create",
    {
      body: {
        amendmentId: input.amendmentId,
        onsite: true,
        app: true,
        email: input.email ?? undefined,
        consents: {
          ...Object.fromEntries(input.consents.map((c) => [c, true])),
          versions: { confidentialite: LEGAL_DOCUMENT_VERSIONS.confidentialite },
        },
      },
    },
  );
  if (error || !data?.url) {
    return { error: await functionError(error, fr.quote.signature.unavailable) };
  }
  return { url: data.url };
}
