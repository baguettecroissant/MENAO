import type { Database } from "@menao/db";
import {
  invoiceAmendmentLabel,
  invoiceCsvParties,
  invoiceRetentionCents,
  invoicesCsv,
  isCreditNote,
} from "@menao/documents";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { fr } from "@/i18n/fr";
import { allRows } from "./all-rows";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";
import { exampleInvoiceList, exampleQuoteList } from "./example-data";
import { examplesActive } from "./examples";

const t = fr.proInvoices;

type QuoteRow = Database["public"]["Functions"]["artisan_quotes"]["Returns"][number];

/** Devis de l'artisan (brouillons et envoyés), comme la liste du site. */
export type ArtisanQuote = Omit<
  QuoteRow,
  "appointment_at" | "sent_at" | "numero" | "last_opened_at" | "open_count"
> & {
  appointment_at: string | null;
  sent_at: string | null;
  numero: string | null;
  /** Suivi d'ouverture (F-306) : nul ou absent sans suivi (exemples compris). */
  last_opened_at?: string | null;
  open_count?: number | null;
};

/** Devis de l'artisan (`artisan_quotes`, droits du compte). Null en cas d'erreur. */
export async function loadArtisanQuotes(): Promise<ArtisanQuote[] | null> {
  if (examplesActive()) return exampleQuoteList();
  const { data, error } = await supabase.rpc("artisan_quotes");
  return error ? null : ((data ?? []) as ArtisanQuote[]);
}

/** Identifiant artisan du compte connecté (les factures sont filtrées dessus, comme sur le site). */
async function myArtisanId(): Promise<string | null> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const { data } = await supabase
    .from("artisans")
    .select("id")
    .eq("id", await myArtisanKey())
    .maybeSingle();
  return data?.id ?? null;
}

export type ArtisanInvoice = {
  id: string;
  numero: string;
  kind: Database["public"]["Enums"]["invoice_kind"];
  issuedOn: string;
  totalTtcCents: number;
  client: string;
  chantier: string;
  /** Facture libre (lot 111 C2a) : réglée le, à régler avant le ; avoir : facture annulée. */
  paidOn?: string | null;
  dueOn?: string | null;
  creditedInvoiceId?: string | null;
  /** Acompte d'un avenant ou avoir de trop-perçu (lot 112 F2) : numéro de l'avenant. */
  amendmentNumber?: number | null;
  /** Retenue de garantie figée sur la facture (situation, solde ; lot 114) : 0 sans retenue. */
  retentionCents?: number;
};

/**
 * Factures de l'artisan (F-35), émises en son nom à chaque paiement, de la plus récente à la plus
 * ancienne, comme sur le site. Null en cas d'erreur.
 */
export async function loadArtisanInvoices(): Promise<ArtisanInvoice[] | null> {
  if (examplesActive()) return exampleInvoiceList();
  const artisanId = await myArtisanId();
  if (!artisanId) return null;
  const invoices = await allRows((from, to) =>
    supabase
      .from("invoices")
      .select(
        "id, numero, kind, issued_on, total_ttc_cents, retention_cents, document, paid_on, due_on, credited_invoice_id, amendment:quote_amendments(number)",
      )
      .eq("artisan_id", artisanId)
      .order("issued_on", { ascending: false })
      .order("numero", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return (
    invoices &&
    invoices.map((invoice) => {
      const { client, chantier } = invoiceCsvParties(invoice.document, t.csv.paymentMode);
      return {
        id: invoice.id,
        numero: invoice.numero,
        kind: invoice.kind,
        issuedOn: invoice.issued_on,
        totalTtcCents: invoice.total_ttc_cents,
        client,
        chantier,
        paidOn: invoice.paid_on,
        dueOn: invoice.due_on,
        creditedInvoiceId: invoice.credited_invoice_id,
        amendmentNumber: invoice.amendment?.number ?? null,
        retentionCents: invoice.retention_cents,
      };
    })
  );
}

/**
 * Export des factures pour le comptable (F-35) : même fichier CSV que le site (`invoicesCsv`),
 * écrit dans le cache de l'application puis proposé au partage (e-mail, Fichiers…).
 */
export async function shareInvoicesCsv(): Promise<boolean> {
  try {
    const artisanId = await myArtisanId();
    if (!artisanId || !(await Sharing.isAvailableAsync())) return false;
    // Toutes les pages, ou rien : jamais un fichier incomplet pour le comptable (F-491).
    const invoices = await allRows((from, to) =>
      supabase
        .from("invoices")
        .select(
          "numero, kind, issued_on, total_ht_cents, total_tva_cents, total_ttc_cents, document",
        )
        .eq("artisan_id", artisanId)
        .order("issued_on")
        .order("numero")
        .order("id")
        .range(from, to),
    );
    if (!invoices) return false;
    const csv = invoicesCsv(
      t.csv.headers,
      invoices.map((invoice) => ({
        numero: invoice.numero,
        issuedOn: invoice.issued_on,
        kind: t.kinds[invoice.kind],
        ...invoiceCsvParties(invoice.document, t.csv.paymentMode),
        totalHtCents: invoice.total_ht_cents,
        totalTvaCents: invoice.total_tva_cents,
        totalTtcCents: invoice.total_ttc_cents,
        credit: isCreditNote(invoice.kind),
        amendment: invoiceAmendmentLabel(invoice.document),
        retentionCents: invoiceRetentionCents(invoice.document),
      })),
      // Colonnes « Avenant » (lot 112 F2) et « Retenue de garantie » (lot 114), comme sur le site.
      { amendmentColumn: true, retentionColumn: true },
    );
    const file = new File(Paths.cache, t.csv.filename);
    file.create({ overwrite: true });
    await file.write(csv);
    await Sharing.shareAsync(file.uri, {
      mimeType: "text/csv",
      UTI: "public.comma-separated-values-text",
    });
    return true;
  } catch {
    return false;
  }
}
