import {
  parisToday,
  quoteAwaitsReply,
  quoteExpired,
  quoteOpeningState,
  type QuoteOpeningInput,
} from "@menao/core";
import { router } from "expo-router";
import { RefreshCw } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FicheButton } from "./fiche-kit";
import { SheetCard } from "./sheet-kit";
import { QuoteOpeningLine } from "./quote-opening-line";
import { QUOTE_STATUS_TONE } from "./quote-status";
import { ExampleLock } from "@/components/examples";
import { listToneColors } from "@/components/list-kit";
import { fr } from "@/i18n/fr";
import { formatCents, formatDay } from "@/lib/format";
import { sharePdf } from "@/lib/pdf";
import { renewQuote, type DepositPayment, type SentQuote } from "@/lib/pro-chantiers";
import { LinkText, Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuoteSent;
const te = fr.proSheet.expired;
const { colors, font, radius, spacing } = theme;

/**
 * Dernier devis envoyé du chantier (F-21), comme sur le site : numéro, montant, réponse du client,
 * PDF envoyé ou signé, puis acompte (F-31) et sa facture. État en pastille, de la même couleur
 * que dans la liste des devis (lot 101, ADR 0443).
 */
export function SentQuoteBlock({
  quote,
  deposit,
  invoice,
  opening = null,
  chantierId,
}: {
  quote: SentQuote;
  deposit: DepositPayment | null;
  invoice: { id: string; numero: string } | null;
  /** Suivi d'ouverture du devis (F-306) ; null sans suivi ou s'il est déjà sur la carte du client. */
  opening?: QuoteOpeningInput;
  /** Null dans un exemple : ni renvoi d'un devis expiré (F-236), ni PDF. */
  chantierId: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const expired = quoteExpired(quote, parisToday());
  // Les mêmes lignes dans une nouvelle version : à renvoyer telle quelle, ou à revoir d'abord.
  async function renew(next: "envoi" | "editeur") {
    if (!chantierId) return;
    setRenewing(true);
    const error = await renewQuote(quote.id);
    setRenewing(false);
    if (error) return toast.error(error);
    router.push(
      next === "envoi"
        ? `/pro-chantier/${chantierId}/devis/envoi`
        : `/pro-chantier/${chantierId}/devis`,
    );
  }
  async function share(target: { quoteId: string } | { invoiceId: string }, name: string) {
    setFailed(false);
    setFailed(!(await sharePdf(target, name)));
  }
  const tone = listToneColors(expired ? "warning" : QUOTE_STATUS_TONE[quote.status]);
  return (
    <SheetCard>
      <View style={styles.head}>
        <Text role="heading" aria-level={2} style={styles.title}>
          {expired
            ? te.title
            : quote.status === "signe"
              ? t.titleSigned
              : quote.status === "refuse"
                ? t.titleRefused
                : t.title}
        </Text>
        {expired || quote.status === "signe" || quote.status === "refuse" ? null : (
          <Text style={[styles.status, { color: tone.fg, backgroundColor: tone.bg }]}>
            {fr.proQuotes.statuses[quote.status]}
          </Text>
        )}
      </View>
      {quote.numero ? (
        <Text style={styles.strong}>
          {t.summary(quote.numero, formatCents(quote.total_ttc_cents))}
        </Text>
      ) : null}
      {quote.sent_at && quote.valid_until ? (
        <Text style={styles.meta}>
          {expired
            ? te.on(formatDay(quote.valid_until))
            : t.sentOn(formatDay(quote.sent_at), formatDay(quote.valid_until))}
        </Text>
      ) : null}
      {expired ? (
        <>
          <Text style={styles.text}>{te.text}</Text>
          <FicheButton
            label={te.renew}
            icon={RefreshCw}
            tall
            loading={renewing}
            onPress={() => void renew("envoi")}
          />
          <FicheButton
            label={te.review}
            variant="secondary"
            disabled={renewing}
            onPress={() => void renew("editeur")}
          />
        </>
      ) : null}
      <QuoteOpeningLine state={quoteOpeningState(opening, quoteAwaitsReply(quote.status))} />
      {quote.status === "signe" && quote.signed_at ? (
        <Text style={styles.success}>{t.signed(formatDay(quote.signed_at))}</Text>
      ) : null}
      {quote.status === "signe" ? (
        deposit?.status === "paye" && deposit.paid_at ? (
          <View style={styles.group}>
            <Text style={styles.success}>
              {t.depositPaid(formatCents(deposit.amount_cents), formatDay(deposit.paid_at))}
            </Text>
            {invoice ? (
              <LinkText
                label={t.depositInvoice(invoice.numero)}
                onPress={() => share({ invoiceId: invoice.id }, invoice.numero)}
              />
            ) : null}
          </View>
        ) : (
          <Text style={styles.text}>
            {deposit?.status === "en_cours" ? t.depositInProgress : t.depositWaiting}
          </Text>
        )
      ) : null}
      {quote.status === "revision_demandee" ? (
        <Text style={styles.strong}>{t.revision}</Text>
      ) : null}
      {quote.status === "refuse" && quote.refusal_reason ? (
        <Text style={styles.strong}>{t.refused(t.refusalReasons[quote.refusal_reason])}</Text>
      ) : null}
      {quote.client_message &&
      (quote.status === "revision_demandee" || quote.status === "refuse") ? (
        <Text style={styles.quote}>{quote.client_message}</Text>
      ) : null}
      <ExampleLock locked={chantierId === null}>
        <LinkText
          label={quote.status === "signe" ? t.viewSigned : t.viewPdf}
          onPress={() => share({ quoteId: quote.id }, quote.numero ?? "devis")}
        />
      </ExampleLock>
      {failed ? <Notice tone="error">{fr.pdf.failed}</Notice> : null}
    </SheetCard>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing(1.5) },
  head: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  title: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  status: {
    overflow: "hidden",
    borderRadius: 999,
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(0.5),
    fontFamily: font.semibold,
    fontSize: 12,
  },
  text: { fontFamily: font.regular, fontSize: 16, lineHeight: 22, color: colors.foreground },
  strong: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  meta: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  success: { fontFamily: font.medium, fontSize: 15, lineHeight: 21, color: colors.success },
  quote: {
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors.background,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2),
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.foreground,
  },
});
