import {
  allowedVatRates,
  balanceDeductionsCents,
  canAmend,
  chantierRights,
  chantierTotalTtcCents,
  DEFAULT_DEPOSIT_PERCENT,
  onsitePaymentWaitUntil,
  parisToday,
  paymentProgress,
  quoteVatBp,
  type AmendmentLine,
  type SignedQuoteLine,
  parseChantierMoneySummary,
} from "@menao/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AmendmentEditor } from "@/components/pro/amendment-editor";
import { fr } from "@/i18n/fr";
import { parseAmendmentDocument } from "@/lib/amendments/view";
import { getChantierDetail } from "@/lib/artisan/chantiers";
import { requireTeamPermission } from "@/lib/artisan/space";
import { mustRead } from "@/lib/supabase/must-read";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.amendment.title} — MENAO` };

/**
 * Avenant d'un chantier (lot 112 F1, F-295, ADR 0488, maquette P112Avenant) : brouillon dicté ou
 * saisi par le patron ou le chef d'équipe, puis envoi, signature sur place et annulation par le
 * patron seul. « nouveau » : le brouillon est créé au premier enregistrement. La base vérifie
 * tout (RLS et fonctions) ; les calculs viennent de @menao/core.
 */
export default async function AmendmentPage({
  params,
}: PageProps<"/pro/chantiers/[id]/avenants/[amendmentId]">) {
  const { id, amendmentId } = await params;
  const isNew = amendmentId === "nouveau";
  if (!UUID.test(id) || (!isNew && !UUID.test(amendmentId))) notFound();
  // Patron et chef d'équipe (ADR 0241) ; argent et décisions finales au patron seul.
  const { supabase, teamPosition } = await requireTeamPermission("chantierDecisions");
  const rights = chantierRights(teamPosition);

  const [c, quote, amendment] = await Promise.all([
    getChantierDetail(supabase, id),
    mustRead(() =>
      supabase
        .from("quotes")
        .select(
          "id, numero, signed_at, total_ttc_cents, payment_schedule, assujetti:document->issuer->assujetti_tva, quote_lines(id, position, type, designation, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, is_option)",
        )
        .eq("chantier_id", id)
        .eq("status", "signe")
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ),
    isNew
      ? null
      : mustRead(() =>
          supabase
            .from("quote_amendments")
            .select(
              "id, quote_id, status, number, updated_at, extra_days, transcript, transcript_language, payment_mode, deposit_percent, quote_amendment_lines(position, direction, type, designation, description, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, quote_line_id)",
            )
            .eq("id", amendmentId)
            .eq("chantier_id", id)
            .maybeSingle(),
        ),
  ]);
  if (!c || !quote) notFound();
  if (isNew ? !canAmend(c.chantier.status) : !amendment) notFound();

  // Avenant envoyé ou signé (lot 112 F2) : état de l'acompte et du trop-perçu (patron).
  const sent = amendment && amendment.status !== "brouillon" && rights.money;
  const [
    { data: siblings },
    { data: payments },
    { data: invoices },
    { data: document },
    { data: onsite },
    { data: moneySummary },
  ] = await Promise.all([
    supabase
      .from("quote_amendments")
      .select("id, number, status, total_ttc_cents")
      .eq("quote_id", amendment?.quote_id ?? quote.id),
    rights.money
      ? supabase.from("payments").select("quote_id, status, amount_cents").eq("chantier_id", id)
      : Promise.resolve({ data: null }),
    rights.money
      ? supabase
          .from("invoices")
          .select("id, kind, total_ttc_cents, credited_invoice_id, amendment_id")
          .eq("chantier_id", id)
      : Promise.resolve({ data: null }),
    sent
      ? supabase.rpc("amendment_document", { p_amendment_id: amendment.id })
      : Promise.resolve({ data: null }),
    // Avenant signé sur place chez un particulier : 7 jours sans paiement (L221-10), avertissement.
    sent && amendment.status === "signe"
      ? supabase
          .from("signature_requests")
          .select("consents")
          .eq("amendment_id", amendment.id)
          .eq("status", "signee")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    // Avenant signé (F-297) : le solde actuel du chantier, lu en base (app.quote_balance).
    sent && amendment.status === "signe"
      ? supabase.rpc("chantier_money_summary", { p_chantier_id: id })
      : Promise.resolve({ data: null }),
  ]);

  const signed: SignedQuoteLine[] = [...(quote.quote_lines ?? [])]
    .filter((l) => !l.is_option)
    .sort((a, b) => a.position - b.position)
    .map((l) => ({
      id: l.id,
      type: l.type,
      designation: l.designation,
      quantityMilli: l.quantity_milli,
      unit: l.unit,
      unitPriceHtCents: l.unit_price_ht_cents,
      vatRateBp: l.vat_rate_bp,
    }));
  const lines: AmendmentLine[] = [...(amendment?.quote_amendment_lines ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((l) => ({
      direction: l.direction,
      type: l.type,
      designation: l.designation,
      description: l.description,
      quantityMilli: l.quantity_milli,
      unit: l.unit,
      unitPriceHtCents: l.unit_price_ht_cents,
      vatRateBp: l.vat_rate_bp,
      quoteLineId: l.quote_line_id,
    }));
  const rates = allowedVatRates(quote.assujetti !== false);
  const others = (siblings ?? []).filter((s) => s.id !== amendment?.id);
  const drafts = others.filter((s) => s.status === "brouillon").map((s) => s.id);
  const signedOthers = others.filter((s) => s.status === "signe").map((s) => s.total_ttc_cents);
  const beforeCents = chantierTotalTtcCents(quote.total_ttc_cents, signedOthers);
  // Solde à la réception avant l'avenant, comme la fiche du chantier (app.quote_balance).
  const paidCents = paymentProgress(
    beforeCents,
    (payments ?? [])
      .filter((p) => p.quote_id === quote.id)
      .map((p) => ({ status: p.status, amountCents: p.amount_cents })),
  ).paidCents;
  const balanceCents = Math.max(
    0,
    beforeCents -
      paidCents -
      balanceDeductionsCents(
        // Avoirs de trop-perçu (lot 112 F2) : rendus au client, ils ne réduisent pas le solde.
        (invoices ?? [])
          .filter((i) => !(i.kind === "avoir" && i.amendment_id))
          .map((i) => ({
            id: i.id,
            kind: i.kind,
            totalTtcCents: i.total_ttc_cents ?? 0,
            creditedInvoiceId: i.credited_invoice_id ?? null,
          })),
      ),
  );
  const state = parseAmendmentDocument(document);
  const consents = onsite?.consents as { par?: string; hors_etablissement?: boolean } | null;
  const onsiteUntil =
    consents?.par === "sur_place" && consents.hors_etablissement === true && state?.signedAt
      ? onsitePaymentWaitUntil(state.signedAt, parisToday())
      : null;
  // % d'acompte du devis signé, proposé pour l'acompte de l'avenant (sinon celui par défaut).
  const quoteDeposit = (Array.isArray(quote.payment_schedule) ? quote.payment_schedule : [])
    .map((t) => t as { trigger?: string; percent?: number })
    .find((t) => t.trigger === "signature")?.percent;
  // Numéro à venir (le patron voit tous les avenants) : donné pour de bon à l'envoi.
  const nextNumber = rights.money ? Math.max(0, ...others.map((s) => s.number ?? 0)) + 1 : null;

  return (
    <AmendmentEditor
      chantierId={id}
      amendmentId={amendment?.id ?? null}
      status={amendment?.status ?? "brouillon"}
      number={amendment?.number ?? nextNumber}
      quote={{ id: quote.id, numero: quote.numero, signedAt: quote.signed_at }}
      clientName={c.client.first_name ?? c.carnet?.display_name ?? null}
      initialLines={lines}
      initialExtraDays={amendment?.extra_days ?? 0}
      initialPayment={{
        mode: amendment?.payment_mode ?? "solde",
        depositPercent: amendment?.deposit_percent ?? null,
      }}
      proposedDepositPercent={
        quoteDeposit && quoteDeposit >= 1 && quoteDeposit <= 99
          ? quoteDeposit
          : DEFAULT_DEPOSIT_PERCENT
      }
      state={
        state
          ? {
              deposit: state.deposit,
              creditNotes: state.creditNotes,
              refund: state.refund,
              onsiteUntil,
            }
          : null
      }
      initialTranscript={amendment?.transcript ?? null}
      drafts={drafts}
      updatedAt={amendment?.updated_at ?? null}
      signedLines={signed}
      rates={rates}
      defaultVat={quoteVatBp(signed, rates, null)}
      open={canAmend(c.chantier.status)}
      patron={rights.money}
      contract={{
        quoteTtcCents: quote.total_ttc_cents,
        signedAmendmentsTtcCents: beforeCents - quote.total_ttc_cents,
        beforeTtcCents: beforeCents,
        paidCents,
        balanceCents:
          amendment?.status === "signe"
            ? (parseChantierMoneySummary(moneySummary)?.balanceCents ?? balanceCents)
            : balanceCents,
      }}
    />
  );
}
