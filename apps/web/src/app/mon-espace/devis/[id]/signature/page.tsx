import { parisToday, quoteExpired, scheduleWithRetention } from "@menao/core";
import { quoteDocumentModel, quotePdfData, type QuoteDocument } from "@menao/documents";
import { Eye } from "lucide-react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ClientFlowPage, ClientSteps } from "@/components/chantier/client-steps";
import { RealObject } from "@/components/objects/objects";
import { PaperSheet } from "@/components/objects/paper-sheet";
import { QuoteSignatureForm } from "@/components/project/quote-signature-form";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

const t = fr.clientQuote;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export const metadata: Metadata = { title: `${t.signature.title} — MENAO` };

/**
 * Signature du devis par le client (F-13), maquettes « Signature du devis » : rappel du devis et
 * de l'échéancier, cases à cocher, puis signature chez le prestataire (code à usage unique).
 */
export default async function QuoteSignaturePage({
  params,
}: PageProps<"/mon-espace/devis/[id]/signature">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) {
    redirect(`/connexion?next=/mon-espace/devis/${id}/signature` as AnyRoute);
  }
  const { data: document } = await supabase.rpc("quote_document", { p_quote_id: id });
  if (!document) notFound();
  const data = quotePdfData(document as unknown as QuoteDocument);
  const quoteHref = `/mon-espace/devis/${id}`;
  const { status } = (document as unknown as QuoteDocument).quote;
  // Déjà répondu, ou expiré (F-491) : retour au devis, qui dit la suite.
  if (status !== "envoye" || quoteExpired({ status, valid_until: data.validUntil }, parisToday())) {
    redirect(quoteHref as AnyRoute);
  }
  const model = quoteDocumentModel(data);
  // Échéancier accepté à la signature, tranche par tranche (F-146 : sans acompte, démarrage).
  const parts = t.scheduleParts;
  const hasDeposit = data.schedule.some((s) => s.trigger === "signature" && s.amountCents > 0);
  const schedule = [
    // Retenue de garantie (lot 114) : solde net à la réception, retenue un an après.
    ...scheduleWithRetention(
      data.schedule,
      data.retention?.mode === "retenue" ? data.retention.amountCents : 0,
    ).map((s) => parts[s.trigger](euros.format(s.amountCents / 100))),
    ...(hasDeposit ? [] : [parts.noDeposit]),
  ].join(", ");

  // Refonte « Nette » (ADR 0256) : le devis à gauche, les cases et la signature à droite.
  return (
    <ClientFlowPage
      backHref={quoteHref as AnyRoute}
      backLabel={t.backToQuote}
      title={t.signature.title}
      lead={t.signature.intro}
      steps={
        <ClientSteps
          label={t.signature.tabs.label}
          steps={[
            { label: t.signature.tabs.sign, state: "current" },
            ...(hasDeposit ? [{ label: t.signature.tabs.deposit, state: "todo" as const }] : []),
          ]}
        />
      }
      aside={
        <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
          <RealObject name="signature" className="-mt-1 size-16" />
          <QuoteSignatureForm quoteId={id} schedule={schedule} />
          <p className="text-center text-xs text-muted-foreground">
            {hasDeposit ? t.signature.depositNext : t.noDeposit.next}
          </p>
        </section>
      }
    >
      <PaperSheet as="section" className="flex flex-col gap-3 p-6 pt-10 sm:p-9 sm:pt-11">
        {data.numero && (
          <p className="text-sm font-semibold text-label">
            {t.signature.summary(data.numero, euros.format(data.totals.totalTtcCents / 100))}
          </p>
        )}
        <p className="font-display text-[2.5rem] leading-none font-bold tracking-tight">
          {euros.format(data.totals.totalTtcCents / 100)}
        </p>
        <ul className="flex flex-col divide-y divide-border border-y border-border text-[0.9375rem]">
          {model.scheduleLines.map((line) => (
            <li key={line} className="py-2.5 text-label">
              {line}
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{model.datesLine}</p>
        <a
          href={`/devis/${id}/pdf`}
          target="_blank"
          rel="noopener"
          className={`${buttonClasses({ variant: "outline", size: "sm", block: false })} mt-1 self-start`}
        >
          <Eye aria-hidden="true" className="size-4" />
          {t.viewPdf}
          <span className="sr-only"> {t.newTab}</span>
        </a>
      </PaperSheet>
    </ClientFlowPage>
  );
}
