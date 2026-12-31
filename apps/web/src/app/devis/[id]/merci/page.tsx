import { Bell, CircleCheck, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SheetRow, sheetCard } from "@/components/pro/sheet";
import { linkDueLabel } from "@/components/project/link-payment";
import { LinkShell } from "@/components/project/link-shell";
import { RefreshWhileWaiting } from "@/components/refresh-while-waiting";
import { Alert, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const t = fr.linkPayment;
const TOKEN = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export const metadata: Metadata = {
  title: `${t.thanksTitle} — MENAO`,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Receipt = {
  kind: "acompte" | "demarrage" | "solde" | "acompte_avenant" | "situation" | "retenue";
  amount_cents: number;
  paid: boolean;
  paid_at: string | null;
  invoice_id: string | null;
  invoice_numero: string | null;
  avenant: number | null;
  situation: number | null;
  remaining_cents: number;
  company: string;
  first_name: string | null;
  email_hint: string | null;
};

/**
 * Après un paiement par carte depuis le lien (F-298, lot 113, maquette « C'est payé ») : merci,
 * montant versé à l'artisan, reste à payer, facture acquittée, et l'accès à l'appli proposé sans
 * insister. Lu par client_link_receipt avec le jeton du lien et la référence du paiement.
 */
export default async function LinkPaidPage({
  params,
  searchParams,
}: PageProps<"/devis/[id]/merci">) {
  const { id: token } = await params;
  const { ref } = await searchParams;
  if (!TOKEN.test(token) || typeof ref !== "string" || !UUID.test(ref)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("client_link_receipt", { p_token: token, p_ref: ref });
  const receipt = data as Receipt | null;
  if (!receipt) notFound();
  const label = linkDueLabel({
    key: receipt.kind,
    kind: receipt.kind,
    amountCents: receipt.amount_cents,
    since: null,
    dueOn: null,
    invoiceNumero: receipt.invoice_numero,
    situationNumber: receipt.situation,
    amendmentNumber: receipt.avenant,
  });
  const amount = euros.format(receipt.amount_cents / 100);

  return (
    <LinkShell>
      <section className={`${sheetCard} mx-auto w-full max-w-md items-center text-center`}>
        <span
          aria-hidden="true"
          className="grid size-14 place-items-center rounded-full bg-success-soft text-success"
        >
          <CircleCheck className="size-7" />
        </span>
        <h1 className="font-display text-[1.75rem] leading-tight font-bold tracking-[-0.02em]">
          {receipt.paid ? t.thanks(receipt.first_name) : t.thanksTitle}
        </h1>
        {receipt.paid ? (
          <p className="text-sm text-label">
            {t.paidDirect(amount, receipt.company, receipt.email_hint)}
          </p>
        ) : (
          <>
            <Alert tone="info">{t.pending}</Alert>
            <RefreshWhileWaiting />
          </>
        )}
        <dl className="w-full rounded-xl bg-background p-3.5 text-left">
          <SheetRow label={label}>{amount}</SheetRow>
          {receipt.paid && receipt.paid_at && (
            <SheetRow label={t.paidOn}>{t.paidOnCard(formatDay(receipt.paid_at))}</SheetRow>
          )}
          <SheetRow label={t.remaining}>{euros.format(receipt.remaining_cents / 100)}</SheetRow>
        </dl>
        <div className="flex flex-wrap justify-center gap-2">
          {receipt.paid && receipt.invoice_id && (
            <a
              href={`/devis/${token}/factures/${receipt.invoice_id}/pdf`}
              target="_blank"
              rel="noopener"
              className={buttonClasses({ variant: "outline", block: false })}
            >
              <FileText aria-hidden="true" className="size-4" />
              {t.invoice}
              <span className="sr-only"> {fr.clientQuote.newTab}</span>
            </a>
          )}
          <Link
            href={`/devis/${token}`}
            className={buttonClasses({ variant: "outline", block: false })}
          >
            {t.backToQuote}
          </Link>
        </div>
        {/* Accès à l'appli proposé discrètement, jamais obligatoire (maquette lot 113). */}
        <div className="flex w-full items-center gap-3 rounded-card border border-dashed border-border p-3.5 text-left">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-strong"
          >
            <Bell className="size-4" />
          </span>
          <span className="flex-1 text-[0.8125rem] text-label">{t.appInvite}</span>
          <Link
            href="/inscription"
            className="text-[0.8125rem] font-semibold text-primary-strong underline-offset-2 hover:underline"
          >
            {t.createAccess}
          </Link>
        </div>
      </section>
    </LinkShell>
  );
}
