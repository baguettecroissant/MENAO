import { depositAboveAdvice, parisToday, quoteExpired, trancheAmount } from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FilePen, MessageCircle, X } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { QuotePaper } from "@/components/documents/quote-paper";
import { ActionSubmit, TipNote } from "@/components/pro/action-kit";
import { PageHead } from "@/components/pro/dossier-kit";
import { ScheduleBar } from "@/components/pro/payment-schedule";
import { FicheButton, FicheScreen, FicheSkeleton, FicheTag } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { decennaleAttestationUrl } from "@/lib/chantiers";
import { formatCents, formatDay } from "@/lib/format";
import { sharePdf, type PdfTarget } from "@/lib/pdf";
import { loadQuote, markQuoteOpened, type ClientQuote } from "@/lib/quotes";
import { useFocusData } from "@/lib/use-focus-data";
import { celebrate, LinkText, Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.quote;
const { colors, font, radius, spacing } = theme;
const TONE = {
  brouillon: "neutral",
  envoye: "primary",
  signe: "success",
  refuse: "danger",
  revision_demandee: "warning",
  remplace: "neutral",
} as const;

/** Paiement de l'acompte encore à faire : prévu (pas de devis sans acompte), rien de payé ni en cours. */
const depositDue = (q: ClientQuote) =>
  q.status === "signe" &&
  trancheAmount(q.data.schedule, "signature") > 0 &&
  q.deposit?.status !== "paye" &&
  q.deposit?.status !== "en_cours";

/**
 * Devis reçu par le client (F-21), comme sur le site : contenu figé à l'envoi, PDF, signature,
 * acompte, demande de modification ou refus. `retour` : fin de la signature ou du paiement.
 * Refonte « Nette » (lot 11) : barre du haut, grand titre et pastille d'état, conseil MENAO sur
 * fond jaune clair, bouton principal collé en bas.
 */
export default function QuoteScreen() {
  const { id, retour } = useLocalSearchParams<{ id: string; retour?: string }>();
  const load = useCallback(() => loadQuote(id), [id]);
  // Signature ou paiement terminés : relances jusqu'à leur enregistrement (webhook).
  const waiting = useCallback(
    (q: ClientQuote | null) =>
      q !== null &&
      ((retour === "signature" && q.status === "envoye") ||
        (retour === "paiement" && depositDue(q))),
    [retour],
  );
  const [quote] = useFocusData(load, waiting);
  // Signature ou acompte tout juste enregistrés au retour de la page sécurisée : moment de
  // réussite, une seule fois (ADR 0197).
  const celebrated = useRef(false);
  const signedNow = retour === "signature" && quote?.status === "signe";
  const paidNow = retour === "paiement" && quote?.deposit?.status === "paye";
  useEffect(() => {
    if (celebrated.current || !(signedNow || paidNow)) return;
    celebrated.current = true;
    celebrate(paidNow ? fr.moments.depositPaid : fr.moments.quoteSigned);
  }, [signedNow, paidNow]);
  // Suivi d'ouverture pour l'artisan (F-306) : une fois par affichage de l'écran, devis chargé.
  const openedFor = useRef<string | null>(null);
  const loaded = quote ? quote.id : null;
  useEffect(() => {
    if (!loaded || openedFor.current === loaded) return;
    openedFor.current = loaded;
    void markQuoteOpened(loaded);
  }, [loaded]);
  const [pdfFailed, setPdfFailed] = useState(false);
  const [downloading, setDownloading] = useState<PdfTarget | null>(null);

  async function download(target: PdfTarget, name: string) {
    setPdfFailed(false);
    setDownloading(target);
    const ok = await sharePdf(target, name);
    setDownloading(null);
    setPdfFailed(!ok);
  }

  if (quote === undefined) return <FicheSkeleton title={t.titleFallback} />;
  if (quote === null) {
    return (
      <FicheScreen title={t.titleFallback}>
        <Notice tone="error">{t.notFound}</Notice>
      </FicheScreen>
    );
  }

  const deposit = quote.data.schedule.find((s) => s.trigger === "signature");
  // Conseil au client (ADR 0158) : acompte de plus de 30 %.
  const advisedDeposit = depositAboveAdvice(quote.data.schedule);
  const hasDeposit = trancheAmount(quote.data.schedule, "signature") > 0;
  const name = quote.data.numero ?? "devis";
  // Devis expiré (F-491) : il ne se signe plus, une nouvelle version se demande.
  const expired = quoteExpired(
    { status: quote.status, valid_until: quote.validUntil },
    parisToday(),
  );
  const askNewVersion = () =>
    router.push({ pathname: "/devis/[id]/modifier", params: { id, expire: "1" } });
  const footer = expired ? (
    <ActionSubmit label={t.expired.request} onPress={askNewVersion} />
  ) : quote.status === "envoye" ? (
    <View style={styles.sign}>
      {/* Le total à côté de la signature, comme sur le site (F-461). */}
      <View>
        <Text style={styles.signLabel}>{t.totalTtc}</Text>
        <Text style={styles.signTotal}>{formatCents(quote.data.totals.totalTtcCents)}</Text>
      </View>
      <View style={styles.flex}>
        <ActionSubmit label={t.sign} onPress={() => router.push(`/devis/${id}/signature`)} />
      </View>
    </View>
  ) : depositDue(quote) ? (
    <ActionSubmit
      label={t.payDeposit(formatCents(deposit?.amountCents ?? 0))}
      onPress={() => router.push(`/devis/${id}/acompte`)}
    />
  ) : undefined;

  return (
    <FicheScreen title={t.titleFallback} footer={footer}>
      <View style={styles.head}>
        <PageHead title={quote.artisan ? t.title(quote.artisan) : t.titleFallback} />
        <View style={styles.status}>
          <FicheTag
            text={expired ? t.expired.chip : t.statuses[quote.status]}
            tone={expired ? "warning" : TONE[quote.status]}
          />
          {quote.status === "envoye" && !expired && quote.validUntil ? (
            <Text style={styles.validity}>{t.validUntil(formatDay(quote.validUntil))}</Text>
          ) : null}
        </View>
      </View>

      {expired && quote.validUntil && retour !== "signature" ? (
        <Notice tone="info">{t.expired.notice(formatDay(quote.validUntil))}</Notice>
      ) : null}
      {advisedDeposit !== null &&
      !expired &&
      (quote.status === "envoye" ||
        (quote.status === "signe" &&
          quote.deposit?.status !== "paye" &&
          quote.deposit?.status !== "en_cours")) ? (
        <TipNote label={t.depositAdviceLabel} text={t.depositAdvice(advisedDeposit)} />
      ) : null}
      {quote.status === "envoye" && retour === "signature" ? (
        <Notice tone="info">{t.signatureReturned}</Notice>
      ) : null}
      {quote.status === "signe" && quote.signedAt ? (
        <Notice tone="success">{t.signedNotice(formatDay(quote.signedAt))}</Notice>
      ) : null}
      {quote.deposit?.status === "paye" && quote.deposit.paidAt ? (
        <View style={styles.paid}>
          <Notice tone="success">
            {t.depositPaid(formatCents(quote.deposit.amountCents), formatDay(quote.deposit.paidAt))}
          </Notice>
          {quote.depositInvoice ? (
            <LinkText
              label={t.depositInvoice(quote.depositInvoice.numero)}
              onPress={() =>
                quote.depositInvoice && router.push(`/document/facture/${quote.depositInvoice.id}`)
              }
            />
          ) : null}
        </View>
      ) : quote.deposit?.status === "en_cours" ? (
        <Notice tone="info">{t.depositInProgress}</Notice>
      ) : quote.status === "signe" && retour === "paiement" ? (
        <Notice tone="info">{t.paymentReturned}</Notice>
      ) : null}
      {quote.status === "revision_demandee" ? (
        <Notice tone="info">
          {t.revisionNotice} {quote.clientMessage}
        </Notice>
      ) : null}
      {quote.status === "refuse" ? <Notice tone="info">{t.refusedNotice}</Notice> : null}
      {quote.status === "remplace" ? (
        <View style={styles.paid}>
          <Notice tone="info">{t.replacedNotice}</Notice>
          {quote.newerId ? (
            <LinkText
              label={t.seeNewVersion}
              onPress={() => quote.newerId && router.replace(`/devis/${quote.newerId}`)}
            />
          ) : null}
        </View>
      ) : null}

      {quote.status === "envoye" && !expired && !hasDeposit ? (
        <View style={styles.noDeposit}>
          <Text style={styles.noDepositChip}>{t.noDeposit.chip}</Text>
          <Text style={styles.noDepositTitle}>{t.noDeposit.title}</Text>
          <Text style={styles.noDepositText}>
            {t.noDeposit.text(formatCents(quote.data.totals.totalTtcCents))}
          </Text>
          <ScheduleBar tranches={quote.data.schedule} />
        </View>
      ) : null}
      <View>
        <QuotePaper
          model={quote.model}
          logoUrl={quote.logoUrl}
          stamp={quote.status === "signe" ? t.statuses.signe : null}
        />
      </View>
      {pdfFailed ? <Notice tone="error">{fr.pdf.failed}</Notice> : null}
      <FicheButton
        label={quote.status === "signe" ? t.signedPdf : t.pdf}
        variant="secondary"
        icon={Download}
        loading={downloading !== null && "quoteId" in downloading}
        onPress={() => download({ quoteId: id }, name)}
      />
      {/* Attestation décennale vérifiée, dès le devis (F-270, ADR 0466).
          TODO(legal): intitulé exact à faire valider. */}
      {quote.decennaleAttestation ? (
        <LinkText
          label={t.decennaleAttestation}
          onPress={() =>
            void decennaleAttestationUrl(quote.chantierId).then(async (url) => {
              if (url) await WebBrowser.openBrowserAsync(url);
              else toast.error(fr.warranties.attestationFailed);
            })
          }
        />
      ) : null}
      {quote.status === "envoye" ? (
        <View style={styles.responses}>
          {expired ? null : (
            <>
              <Text style={styles.small}>
                {hasDeposit ? t.signature.depositNext : t.noDeposit.next}
              </Text>
              <FicheButton
                label={t.requestChange}
                variant="secondary"
                icon={FilePen}
                onPress={() => router.push(`/devis/${id}/modifier`)}
              />
            </>
          )}
          <FicheButton
            label={t.refuse}
            variant="secondary"
            icon={X}
            onPress={() => router.push(`/devis/${id}/refuser`)}
          />
        </View>
      ) : null}
      {/* Une question sur le devis : la conversation avec l'artisan (F-265, P2-26). */}
      <FicheButton
        label={t.ask(quote.artisan)}
        variant="secondary"
        icon={MessageCircle}
        onPress={() => router.push(`/conversation/${quote.chantierId}`)}
      />
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  noDeposit: {
    gap: spacing(2),
    padding: spacing(4),
    borderRadius: radius.card,
    backgroundColor: colors["success-soft"],
  },
  noDepositChip: {
    alignSelf: "flex-start",
    overflow: "hidden",
    borderRadius: 999,
    backgroundColor: colors.success,
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1),
    fontFamily: font.semibold,
    fontSize: 12,
    color: "#ffffff",
  },
  noDepositTitle: {
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 26,
    color: colors.foreground,
  },
  noDepositText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  head: { gap: spacing(2.5) },
  flex: { flex: 1 },
  sign: { flexDirection: "row", alignItems: "center", gap: spacing(4) },
  signLabel: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  signTotal: { fontFamily: font.display, fontSize: 21, color: colors.foreground },
  status: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing(3) },
  validity: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  paid: { gap: spacing(2) },
  responses: { gap: spacing(2.5) },
  small: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
});
