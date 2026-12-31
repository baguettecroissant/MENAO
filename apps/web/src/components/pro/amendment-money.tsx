"use client";

import { SETTLEMENT_METHODS, parisToday, type SettlementMethod } from "@menao/core";
import { CreditCard, Landmark } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { OnsitePaymentNotice } from "@/components/pro/onsite-signature";
import { SettlementButton } from "@/components/pro/settlement-drawer";
import { SheetChip, SheetRow, SheetSection } from "@/components/pro/sheet";
import { Alert, Button, Field } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type {
  AmendmentCreditNote,
  AmendmentDepositState,
  AmendmentRefundState,
} from "@/lib/amendments/view";
import { recordAmendmentRefund, refundAmendmentByCard } from "@/lib/artisan/amendment-actions";
import { formatDay } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";

/**
 * Argent d'un avenant envoyé ou signé, vu par le patron (lot 112 F2, F-296, ADR 0489, maquettes
 * P112F2Acompte et P112F2Avoir) : état de l'acompte et règlement noté, trop-perçu et avoir émis à
 * la signature, remboursement par carte (Stripe, compte de l'artisan) ou noté. MENAO ne touche
 * jamais l'argent (règle 12) ; la base décide de tout.
 */
const t = fr.pro.amendment;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
const DEPOSIT_TONES = {
  a_payer: "warning",
  en_cours: "primary",
  paye: "success",
  au_solde: "neutral",
} as const;

export function AmendmentDepositCard({
  chantierId,
  amendmentId,
  number,
  percent,
  deposit,
  onsiteUntil,
  clientName,
}: {
  chantierId: string;
  amendmentId: string;
  number: number | null;
  percent: number | null;
  deposit: AmendmentDepositState;
  onsiteUntil: string | null;
  clientName: string | null;
}) {
  const td = t.deposit;
  return (
    <SheetSection
      id="avenant-acompte"
      title={td.title}
      badge={
        <SheetChip tone={DEPOSIT_TONES[deposit.status]} dot>
          {td.statuses[deposit.status]}
        </SheetChip>
      }
    >
      <dl>
        {percent !== null && (
          <SheetRow label={td.requested(percent)}>{money(deposit.amountCents)}</SheetRow>
        )}
        {deposit.status === "paye" && deposit.paidOn && (
          <SheetRow label={td.paidOn(formatDay(deposit.paidOn))}>
            {deposit.invoiceId && deposit.invoiceNumero ? (
              <a
                href={`/factures/${deposit.invoiceId}/pdf`}
                target="_blank"
                rel="noopener"
                className="text-primary-strong hover:underline"
              >
                {td.invoice(deposit.invoiceNumero)}
              </a>
            ) : (
              money(deposit.amountCents)
            )}
          </SheetRow>
        )}
      </dl>
      {deposit.status === "a_payer" && (
        <OnsitePaymentNotice until={onsiteUntil} text={td.onsiteWait} />
      )}
      {deposit.canPay && amendmentId && (
        <div className="self-start">
          <SettlementButton
            chantierId={chantierId}
            kind="acompte_avenant"
            amendmentId={amendmentId}
            amountCents={deposit.amountCents}
            clientName={clientName}
            heading={number ? td.settle(number) : td.title}
          />
        </div>
      )}
    </SheetSection>
  );
}

/** « Ce que fait MENAO » : la moins-value dépasse ce qui reste à facturer ; avoir à la signature. */
export function AmendmentOverpaymentCard({
  number,
  totalTtcCents,
  restBeforeCents,
  excessCents,
  creditNotes,
}: {
  number: number | null;
  totalTtcCents: number;
  restBeforeCents: number;
  excessCents: number;
  creditNotes: readonly AmendmentCreditNote[];
}) {
  const to = t.overpayment;
  return (
    <SheetSection id="avenant-trop-percu" title={to.title}>
      <dl>
        <SheetRow label={to.restBefore}>{money(restBeforeCents)}</SheetRow>
        <SheetRow label={to.amendment(number)}>
          <span className="text-danger">{money(totalTtcCents)}</span>
        </SheetRow>
        <SheetRow label={to.balance}>{money(0)}</SheetRow>
      </dl>
      <div className="flex items-start justify-between gap-3 rounded-card bg-warning-soft px-4 py-3.5">
        <span className="flex flex-col gap-0.5 text-sm">
          <span className="font-semibold">{to.excess}</span>
          {creditNotes.length === 0 ? (
            <span className="text-label">{to.atSignature}</span>
          ) : (
            creditNotes.map((n) => (
              <a
                key={n.invoiceId}
                href={`/factures/${n.invoiceId}/pdf`}
                target="_blank"
                rel="noopener"
                className="text-label hover:underline"
              >
                {to.credit(n.numero)}
              </a>
            ))
          )}
        </span>
        <span className="font-display text-xl font-bold whitespace-nowrap text-warning tabular-nums">
          {money(excessCents)}
        </span>
      </div>
    </SheetSection>
  );
}

/**
 * « Rembourser <client> » : par carte via Stripe (si un paiement par carte via MENAO existe,
 * confirmation avant l'envoi) ou remboursement noté (moyen et date).
 */
export function AmendmentRefundCard({
  chantierId,
  client,
  refund,
  creditNotes,
}: {
  chantierId: string;
  client: string;
  refund: AmendmentRefundState;
  creditNotes: readonly AmendmentCreditNote[];
}) {
  const tr = t.refund;
  const router = useRouter();
  const name = useId();
  const today = parisToday();
  const [choice, setChoice] = useState<"carte" | "note">(refund.canRefundByCard ? "carte" : "note");
  const [confirming, setConfirming] = useState(false);
  const [method, setMethod] = useState<SettlementMethod>("virement");
  const [refundedOn, setRefundedOn] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const done = refund.status === "rembourse";
  const pendingNotes = creditNotes.filter((n) => n.refundStatus === "a_rembourser");
  const amount = money(refund.amountCents);

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setError(null);
    start(async () => {
      const result = await reachServer(fn());
      if (!result.ok) return setError(result.error);
      setConfirming(false);
      router.refresh();
    });
  };
  const byCard = () =>
    run(async () => {
      for (const n of pendingNotes) {
        const result = await refundAmendmentByCard(n.invoiceId, chantierId);
        if (!result.ok) return result;
      }
      return { ok: true };
    });
  const noted = () =>
    run(async () => {
      for (const n of pendingNotes) {
        const result = await recordAmendmentRefund({
          invoiceId: n.invoiceId,
          chantierId,
          method,
          refundedOn,
        });
        if (!result.ok) return result;
      }
      return { ok: true };
    });

  const option = (value: "carte" | "note", title: string, hint: string) => {
    const checked = choice === value;
    return (
      <label
        className={`flex cursor-pointer items-start gap-2.5 rounded-card px-3.5 py-3 text-sm ${
          checked ? "border-2 border-primary bg-primary-soft" : "border border-border"
        }`}
      >
        <input
          type="radio"
          name={name}
          value={value}
          checked={checked}
          onChange={() => {
            setChoice(value);
            setConfirming(false);
          }}
          className="mt-0.5 size-[1.125rem] shrink-0 accent-primary"
        />
        <span className="flex flex-col">
          <span className="font-semibold">{title}</span>
          <span className="text-label">{hint}</span>
        </span>
      </label>
    );
  };

  return (
    <SheetSection
      id="avenant-rembourser"
      title={tr.title(client)}
      badge={
        <SheetChip tone={done ? "success" : "warning"} dot>
          {done ? tr.done : tr.todo}
        </SheetChip>
      }
    >
      {done ? (
        <p className="text-sm text-label">
          {refund.refundedOn ? tr.refundedOn(formatDay(refund.refundedOn)) : tr.done}
        </p>
      ) : (
        <>
          <div role="radiogroup" aria-label={tr.title(client)} className="flex flex-col gap-2.5">
            {refund.canRefundByCard && option("carte", tr.card, tr.cardHint)}
            {option("note", tr.noted, tr.notedHint)}
          </div>
          {choice === "note" && (
            <div className="flex flex-col gap-4">
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-semibold text-muted-foreground">
                  {tr.method}
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {SETTLEMENT_METHODS.map((m) => (
                    <label
                      key={m}
                      className={`flex cursor-pointer items-center justify-center rounded-card px-2 py-2.5 text-center text-[0.8125rem] font-semibold has-focus-visible:outline-2 has-focus-visible:outline-primary ${
                        method === m
                          ? "border-2 border-primary bg-primary-soft text-primary-strong"
                          : "border border-border bg-surface hover:bg-background"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`${name}-moyen`}
                        value={m}
                        checked={method === m}
                        onChange={() => setMethod(m)}
                        className="sr-only"
                      />
                      {fr.pro.settlement.methods[m]}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field
                label={tr.date}
                name="refundedOn"
                type="date"
                value={refundedOn}
                max={today}
                onChange={(e) => setRefundedOn(e.target.value)}
                required
              />
            </div>
          )}
          {choice === "carte" && confirming && <Alert tone="info">{tr.confirmHint}</Alert>}
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            {choice === "carte" && confirming && (
              <Button
                type="button"
                variant="outline"
                block={false}
                disabled={pending}
                onClick={() => setConfirming(false)}
              >
                {tr.back}
              </Button>
            )}
            <Button
              type="button"
              block={false}
              disabled={pending || pendingNotes.length === 0}
              onClick={() =>
                choice === "note" ? noted() : confirming ? byCard() : setConfirming(true)
              }
            >
              {choice === "carte" ? (
                <CreditCard aria-hidden="true" className="size-4" />
              ) : (
                <Landmark aria-hidden="true" className="size-4" />
              )}
              {pending
                ? tr.saving
                : choice === "note"
                  ? tr.note
                  : confirming
                    ? tr.confirm(amount)
                    : tr.submit(amount)}
            </Button>
          </div>
        </>
      )}
    </SheetSection>
  );
}
