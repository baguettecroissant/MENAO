import { chantierPayments, parseChantierMoneySummary, paymentProgress } from "@menao/core";
import { Check } from "lucide-react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ClientFlowPage, ClientSteps } from "@/components/chantier/client-steps";
import { PaymentAside } from "@/components/chantier/payment-aside";
import { BalancePayButton } from "@/components/project/balance-pay-button";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { canPayInstallments } from "@/lib/project/installments";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

const t = fr.balance;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Paiement du solde (F-32), maquettes « Paiement du solde » : échéancier (déjà payé, à payer
 * aujourd'hui), bénéficiaire (l'entreprise de l'artisan), paiement Stripe sur son compte. Le
 * montant est calculé par la base à l'ouverture du paiement (total − acomptes).
 */
export default async function BalancePage({
  params,
}: PageProps<"/mon-espace/chantiers/[id]/solde">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) {
    redirect(`/connexion?next=/mon-espace/chantiers/${id}/solde` as AnyRoute);
  }
  const chantierHref = `/mon-espace/chantiers/${id}` as AnyRoute;
  const { data: rows } = await supabase.rpc("particulier_chantiers", { p_chantier_id: id });
  const c = rows?.[0];
  if (!c) notFound();
  if (c.status !== "receptionne" || !c.quote_id || c.balance_status === "paye") {
    redirect(chantierHref);
  }
  const [{ data: quote }, { data: payments }, { data: issuer }, { data: money }] =
    await Promise.all([
      supabase.from("quotes").select("total_ttc_cents").eq("id", c.quote_id).single(),
      supabase.from("payments").select("status, amount_cents").eq("quote_id", c.quote_id),
      supabase.rpc("quote_document", { p_quote_id: c.quote_id }),
      supabase.rpc("chantier_money_summary", { p_chantier_id: id }),
    ]);
  const progress = paymentProgress(
    quote?.total_ttc_cents ?? 0,
    (payments ?? []).map((p) => ({ status: p.status, amountCents: p.amount_cents })),
  );
  // Argent du chantier lu en base (F-297) : avenants signés compris, comme dans l'appli.
  const summary = parseChantierMoneySummary(money);
  const payable = summary ? chantierPayments(summary) : null;
  const total = payable?.totalCents ?? quote?.total_ttc_cents ?? 0;
  const paidCents = payable?.collectedCents ?? progress.paidCents;
  const company =
    (issuer as { issuer?: { raison_sociale?: string | null } } | null)?.issuer?.raison_sociale ??
    c.artisan_name;
  // Reste réel lu en base : avenants et situations compris (F-297), net de la retenue (F-308).
  const amountCents = c.balance_cents ?? progress.remainingCents;
  const amount = euros.format(amountCents / 100);
  const installments = await canPayInstallments(supabase, id, amountCents);
  // Retenue de garantie (lot 114) gardée par le client : le solde en est net.
  const retention = summary?.retention;
  const retentionCents =
    retention?.mode === "retenue" && retention.state !== "payee" ? retention.totalCents : 0;

  // Refonte « Nette » (ADR 0256) : le chantier à gauche, le paiement à droite.
  return (
    <ClientFlowPage
      backHref={chantierHref}
      backLabel={t.back}
      title={t.title}
      lead={t.intro}
      steps={
        <ClientSteps
          label={fr.reception.stepsLabel}
          steps={[
            { label: fr.reception.steps.pv, state: "done" },
            { label: fr.reception.steps.solde, state: "current" },
            { label: fr.reception.steps.avis, state: "todo" },
          ]}
        />
      }
      aside={
        <PaymentAside
          label={t.today}
          amount={amount}
          beneficiary={t.beneficiary(company)}
          notes={[t.direct, fr.clientQuote.deposit.methods]}
          secure={fr.clientQuote.deposit.secure}
        >
          {c.balance_status === "en_cours" ? (
            <Alert tone="info">{t.inProgress}</Alert>
          ) : (
            <BalancePayButton chantierId={id} amount={amount} installments={installments} />
          )}
        </PaymentAside>
      }
    >
      <section className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
        <h2 className="pb-2 text-lg">{t.summaryTitle}</h2>
        <dl className="flex flex-col divide-y divide-border border-t border-border text-[0.9375rem]">
          <div className="flex items-baseline justify-between gap-3 py-3">
            <dt className="text-muted-foreground">{t.total}</dt>
            <dd className="font-semibold">{euros.format(total / 100)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="flex items-center gap-2 text-muted-foreground">
              <Check aria-hidden="true" className="size-4 text-success" />
              {t.paid}
            </dt>
            <dd className="font-semibold">{euros.format(paidCents / 100)}</dd>
          </div>
          {retentionCents > 0 && (
            <div className="flex items-baseline justify-between gap-3 py-3">
              <dt className="text-muted-foreground">{t.retention}</dt>
              <dd className="font-semibold">{euros.format(retentionCents / 100)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-3 py-3">
            <dt className="font-bold">{t.today}</dt>
            <dd className="font-display text-lg font-bold">{amount}</dd>
          </div>
        </dl>
      </section>
    </ClientFlowPage>
  );
}
