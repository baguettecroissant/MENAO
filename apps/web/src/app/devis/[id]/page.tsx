import {
  chantierPayments,
  parseChantierMoneySummary,
  parseLinkPaymentView,
  scheduleWithRetention,
  trancheAmount,
} from "@menao/core";
import { quoteDocumentModel, quotePdfData, type QuoteDocument } from "@menao/documents";
import { Eye, Mail, Phone } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { mustRead } from "@/lib/supabase/must-read";
import { ScheduleBar } from "@/components/pro/payment-schedule";
import { QuotePaper } from "@/components/pro/quote-paper";
import { ChantierPaymentsCard } from "@/components/pro/chantier-sheet";
import { SheetRow, sheetCard } from "@/components/pro/sheet";
import { AmendmentCard, SignedAmendmentCard } from "@/components/project/amendment-card";
import { LinkPaymentPanel } from "@/components/project/link-payment";
import { LinkShell } from "@/components/project/link-shell";
import { RetentionReserve } from "@/components/project/retention-reserve";
import { QuoteLinkOpened, QuoteLinkSignForm } from "@/components/project/quote-link-sign";
import { QuoteResponse } from "@/components/project/quote-response";
import { RefreshWhileWaiting } from "@/components/refresh-while-waiting";
import { Alert, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { parseAmendmentDocument, type AmendmentView } from "@/lib/amendments/view";
import { formatDay } from "@/lib/format";
import { paymentsOpen } from "@/lib/launch";
import { reportReserveByLink } from "@/lib/project/link-payment-actions";
import { createClient } from "@/lib/supabase/server";

const t = fr.clientQuote;
const tl = fr.quoteLink;
const TOKEN = /^[0-9a-f]{64}$/;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

// Lien personnel : jamais indexé, jamais mis en cache.
export const metadata: Metadata = {
  title: `${tl.metaTitle} — MENAO`,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type LinkView = {
  document: QuoteDocument;
  quote_status: "envoye" | "signe" | "refuse" | "revision_demandee" | "remplace";
  valid_until: string | null;
  expired: boolean;
  chantier_status: string;
  can_answer: boolean;
  superseded: boolean;
  client_email: boolean;
};

/** Avenant du devis signé vu par le lien (client_amendments, lot 112 F1). */
type LinkAmendment = {
  id: string;
  number: number | null;
  status: string;
  can_answer: boolean;
  /** Lot 112 F2 : acompte demandé et trop-perçu (null : aucun). */
  deposit?: unknown;
  refund?: unknown;
};

/** Avenants du devis signé : à signer (document complet) et signés (PDF). */
async function loadAmendments(supabase: Awaited<ReturnType<typeof createClient>>, token: string) {
  const { data } = await supabase.rpc("client_amendments", { p_token: token });
  const rows = (Array.isArray(data) ? data : []) as LinkAmendment[];
  const document = (a: LinkAmendment) =>
    supabase
      .rpc("client_amendment_document", { p_token: token, p_amendment_id: a.id })
      .then(({ data: doc }) => parseAmendmentDocument(doc));
  const [toSign, money] = await Promise.all([
    Promise.all(rows.filter((a) => a.can_answer).map(document)),
    // Avenants signés avec un acompte ou un trop-perçu (lot 112 F2) : information seule.
    Promise.all(
      rows
        .filter((a) => a.status === "signe" && (a.deposit != null || a.refund != null))
        .map(document),
    ),
  ]);
  return {
    toSign: toSign.filter((a): a is AmendmentView => a !== null).reverse(),
    money: money.filter((a): a is AmendmentView => a !== null).reverse(),
    signed: rows.filter((a) => a.status === "signe").reverse(),
  };
}

/**
 * Devis reçu par lien par le client d'un artisan, sans compte (F-285, ADR 0480, maquette lot 111
 * « Le lien ») : le devis tel qu'envoyé, le total et l'échéancier, puis signer, demander une
 * modification ou refuser. Le jeton du lien est le seul droit, vérifié par la base.
 */
export default async function QuoteLinkPage({ params, searchParams }: PageProps<"/devis/[id]">) {
  const { id: token } = await params;
  if (!TOKEN.test(token)) notFound();
  const { signature, avenant } = await searchParams;
  const supabase = await createClient();
  const data = await mustRead(() => supabase.rpc("client_quote_view", { p_token: token }));
  const view = data as LinkView | null;

  if (!view) {
    return (
      <LinkShell>
        <section className={`${sheetCard} mx-auto max-w-lg text-center`}>
          <h1 className="text-xl font-bold">{tl.goneTitle}</h1>
          <p className="text-sm text-label">{tl.goneText}</p>
        </section>
      </LinkShell>
    );
  }

  const doc = quotePdfData(view.document);
  const model = quoteDocumentModel(doc);
  const artisan = doc.issuer.tradeName ?? doc.issuer.name;
  const deposit = trancheAmount(doc.schedule, "signature");
  const parts = t.scheduleParts;
  // Retenue de garantie (lot 114) : la tranche de la réception est nette, la retenue suit.
  const retention = doc.retention?.mode === "retenue" ? doc.retention : null;
  const tranches = scheduleWithRetention(doc.schedule, retention?.amountCents ?? 0);
  const schedule = [
    ...tranches.map((s) => parts[s.trigger](euros.format(s.amountCents / 100))),
    ...(deposit > 0 ? [] : [parts.noDeposit]),
  ].join(", ");
  const status = view.quote_status;
  const [amendments, pay, money] =
    status === "signe"
      ? await Promise.all([
          loadAmendments(supabase, token),
          // Lot 113 (ADR 0491) : la somme due maintenant et les paiements du chantier, en base.
          supabase
            .rpc("client_link_payment", { p_token: token })
            .then(({ data: d }) => parseLinkPaymentView(d)),
          supabase.rpc("client_chantier_money_summary", { p_token: token }).then(({ data: d }) => {
            const summary = parseChantierMoneySummary(d);
            return summary ? chantierPayments(summary) : null;
          }),
        ])
      : [{ toSign: [], money: [], signed: [] }, null, null];
  const dueNow = pay?.due ?? null;
  const signedAt = view.document.quote.signed_at;
  // Retour de signature pas encore enregistré (webhook) : la page se relit seule (F-491).
  const signatureWaiting = status === "envoye" && signature === "terminee";
  const amendmentWaiting = avenant === "signe" && amendments.toSign.length > 0;
  // Devis expiré : la base accepte encore une demande de nouvelle version ou un refus.
  const canRenew =
    status === "envoye" &&
    view.expired &&
    !view.superseded &&
    view.chantier_status === "devis_envoye";
  const answers = view.can_answer ? (
    <>
      <QuoteLinkSignForm token={token} schedule={schedule} askEmail={!view.client_email} />
      <QuoteResponse token={token} />
    </>
  ) : canRenew ? (
    <QuoteResponse token={token} expired />
  ) : null;
  const amendmentCards = amendments.toSign.map((a) => (
    <AmendmentCard
      key={a.id}
      view={a}
      pdfHref={`/devis/${token}/avenants/${a.id}/pdf`}
      token={token}
      askEmail={!view.client_email}
    />
  ));
  const logoUrl = view.document.issuer.logo_path ? `/devis/${token}/logo` : null;

  return (
    <LinkShell>
      <QuoteLinkOpened token={token} />
      <header className="flex flex-col gap-1.5">
        <h1 className="font-display text-[1.75rem] leading-tight font-bold tracking-[-0.02em] sm:text-[2.25rem]">
          {tl.from(artisan)}
        </h1>
        <p className="text-sm text-label">
          {tl.chantier(doc.site.title, doc.numero)}
          {status === "envoye" && view.valid_until && !view.expired && (
            <> · {t.validUntil(formatDay(view.valid_until))}</>
          )}
        </p>
      </header>
      <div className="grid items-start gap-6 pb-10 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {view.superseded && <Alert tone="info">{tl.superseded}</Alert>}
          {canRenew && !signatureWaiting && view.valid_until && (
            <Alert tone="info">{t.expired.notice(formatDay(view.valid_until))}</Alert>
          )}
          {signatureWaiting && <Alert tone="info">{tl.signatureReturned}</Alert>}
          {status === "signe" && (
            <Alert tone="success">
              {signedAt ? tl.signed(formatDay(signedAt)) : t.statuses.signe}{" "}
              {dueNow
                ? null
                : deposit > 0
                  ? tl.depositDue(euros.format(deposit / 100), artisan)
                  : tl.afterSign(artisan)}
            </Alert>
          )}
          {status === "revision_demandee" && !view.superseded && (
            <Alert tone="info">{tl.revisionSent}</Alert>
          )}
          {status === "refuse" && <Alert tone="info">{tl.refused}</Alert>}
          {avenant === "signe" && (
            <Alert tone={amendmentWaiting ? "info" : "success"}>
              {amendmentWaiting ? fr.clientAmendment.signedReturn : fr.clientAmendment.signedDone}
            </Alert>
          )}
          {amendmentWaiting ? (
            <RefreshWhileWaiting>{amendmentCards}</RefreshWhileWaiting>
          ) : (
            amendmentCards
          )}
          {/* Acompte d'avenant dû : payé depuis « À payer maintenant » (lot 113). */}
          {amendments.money
            .filter((a) => !pay || !a.deposit || a.deposit.status !== "a_payer")
            .map((a) => (
              <SignedAmendmentCard key={a.id} view={a} canPayOnline={false} />
            ))}
          <QuotePaper
            model={model}
            label={t.document}
            clipped={false}
            logoUrl={logoUrl}
            stamp={status === "signe" ? t.statuses.signe : null}
          />
          <a
            href={`/devis/${token}/pdf`}
            target="_blank"
            rel="noopener"
            className={`${buttonClasses({ variant: "outline", block: false })} self-start`}
          >
            <Eye aria-hidden="true" className="size-4" />
            {status === "signe" ? t.downloadSigned : t.viewPdf}
            <span className="sr-only"> {t.newTab}</span>
          </a>
          {amendments.signed.map((a) => (
            <a
              key={a.id}
              href={`/devis/${token}/avenants/${a.id}/pdf`}
              target="_blank"
              rel="noopener"
              className={`${buttonClasses({ variant: "outline", block: false })} self-start`}
            >
              <Eye aria-hidden="true" className="size-4" />
              {fr.clientAmendment.document(a.number ?? 0)}
              <span className="sr-only"> {t.newTab}</span>
            </a>
          ))}
        </div>
        <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
          {pay && <LinkPaymentPanel token={token} view={pay} cardOpen={paymentsOpen} />}
          {pay && (
            <RetentionReserve
              report={reportReserveByLink.bind(null, token)}
              retention={pay.retention}
              company={pay.company}
            />
          )}
          {money && <ChantierPaymentsCard money={money} />}
          <section aria-labelledby="total-devis" className={sheetCard}>
            <div className="flex flex-col gap-1">
              <h2 id="total-devis" className="font-sans text-sm font-semibold text-label">
                {t.totalTtc}
              </h2>
              <span className="font-display text-[2.25rem] leading-none font-bold tracking-[-0.03em] tabular-nums">
                {euros.format(doc.totals.totalTtcCents / 100)}
              </span>
            </div>
            <dl>
              <SheetRow label={t.totalHt}>{euros.format(doc.totals.totalHtCents / 100)}</SheetRow>
              <SheetRow label={t.totalTva}>{euros.format(doc.totals.totalTvaCents / 100)}</SheetRow>
            </dl>
            {doc.schedule.length > 0 && (
              <div className="flex flex-col gap-2 rounded-xl bg-background p-3.5">
                <span className="text-[0.8125rem] font-bold tracking-[0.04em] text-muted-foreground uppercase">
                  {t.toPay}
                </span>
                <ScheduleBar tranches={doc.schedule} height="h-2.5" />
                {tranches.map((tranche) => (
                  <div
                    key={`${tranche.trigger}-${tranche.percent}`}
                    className="flex justify-between gap-3 text-sm"
                  >
                    <span className="text-label">
                      {tranche.trigger === "retenue"
                        ? t.trancheRetention
                        : tranche.trigger === "signature"
                          ? t.trancheSignature(tranche.percent)
                          : tranche.trigger === "demarrage"
                            ? t.trancheDemarrage(tranche.percent)
                            : t.trancheReception}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {euros.format(tranche.amountCents / 100)}
                    </span>
                  </div>
                ))}
                {doc.retention?.mode === "caution" && (
                  <p className="text-[0.8125rem] text-muted-foreground">{t.retentionCaution}</p>
                )}
              </div>
            )}
            {signatureWaiting ? <RefreshWhileWaiting>{answers}</RefreshWhileWaiting> : answers}
            <p className="text-center text-xs text-muted-foreground">{tl.noMoney}</p>
          </section>
          {(doc.issuer.phone || doc.issuer.email) && (
            <section className={sheetCard} aria-labelledby="contact-artisan">
              <h2 id="contact-artisan" className="font-sans text-sm font-semibold text-label">
                {tl.contact}
              </h2>
              <div className="flex flex-wrap gap-2">
                {doc.issuer.phone && (
                  <a
                    href={`tel:${doc.issuer.phone.replace(/\s/g, "")}`}
                    className={buttonClasses({ variant: "outline", size: "sm", block: false })}
                  >
                    <Phone aria-hidden="true" className="size-4" />
                    {tl.call}
                  </a>
                )}
                {doc.issuer.email && (
                  <a
                    href={`mailto:${doc.issuer.email}`}
                    className={buttonClasses({ variant: "outline", size: "sm", block: false })}
                  >
                    <Mail aria-hidden="true" className="size-4" />
                    {tl.write}
                  </a>
                )}
              </div>
            </section>
          )}
        </aside>
      </div>
    </LinkShell>
  );
}
