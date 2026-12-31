import {
  isExampleId,
  matchesMoneyQuery,
  MONEY_SEARCH_MIN,
  quoteAwaitsReply,
  quoteFigures,
  quoteGroups,
  quoteOpeningState,
  quoteReminderState,
} from "@menao/core";
import { router } from "expo-router";
import { FileCheck2, FileClock, Layers, Plus } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { EmptyState } from "@/components/empty-state";
import { ExampleBadge } from "@/components/examples";
import { ListGroup, ListRow, ListSearch } from "@/components/list-kit";
import { MiniSheet } from "@/components/mini-sheet";
import { FicheButton } from "@/components/pro/fiche-kit";
import { Fold, FoldGroup, FoldLines } from "@/components/pro/fold";
import { SectionHead } from "@/components/pro/money-kit";
import { MoneyHeader } from "@/components/pro/money-switcher";
import { quoteOpeningText } from "@/components/pro/quote-opening-line";
import { QuoteRemindButton, useQuoteReminders } from "@/components/pro/quote-remind-button";
import { QUOTE_STATUS_TONE } from "@/components/pro/quote-status";
import { FiltersSkeleton, ListRowsSkeleton } from "@/components/skeletons";
import { fr } from "@/i18n/fr";
import { useExamplesActive } from "@/lib/examples";
import { formatCents, formatDayMonthAbbr, formatDayMonthNumeric, formatTime } from "@/lib/format";
import { prefetchChantier } from "@/lib/prefetch";
import { loadArtisanQuotes, type ArtisanQuote } from "@/lib/pro-documents";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Screen, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuotes;
const { colors, font, spacing } = theme;

/** Au-delà, les devis signés sont repliés en une ligne. */
const SIGNED_OPEN = 3;

/** « Ouvert … » ou « Pas encore ouvert » d'un devis envoyé (F-306), sinon rien. */
function openingText(q: ArtisanQuote): string | null {
  const state = quoteOpeningState(
    typeof q.open_count === "number"
      ? { open_count: q.open_count, last_opened_at: q.last_opened_at ?? null }
      : null,
    quoteAwaitsReply(q.status),
  );
  return state ? quoteOpeningText(state) : null;
}

/**
 * Devis de l'artisan (F-455, comme F-454 sur le site, ADR 0616), une seule page : ceux à envoyer,
 * ceux qui attendent la réponse du client (« Relancer » d'un toucher), les signés, puis les refusés
 * et remplacés repliés. Dans l'onglet Argent (ADR 0188), sous ses onglets (`switcher`).
 */
export function ArtisanQuotesScreen({
  switcher,
  onLibrary,
}: {
  switcher: ReactNode;
  /** « Mes ouvrages » (ADR 0293), rangé dans Devis comme sur le site (ADR 0447). */
  onLibrary: () => void;
}) {
  const [rows, reload] = useFocusData(loadArtisanQuotes, undefined, "tab:devis");
  const [query, setQuery] = useState("");
  const reminders = useQuoteReminders();
  const examples = useExamplesActive();
  // Squelette des lignes pendant le premier chargement, puis fondu (ADR 0192).
  const reveal = useReveal(rows !== undefined);
  const header = (
    <MoneyHeader
      switcher={switcher}
      // « Nouveau devis » pour un client de l'artisan (F-285, ADR 0480).
      add={
        <FicheButton
          label={fr.proClients.newQuote}
          icon={Plus}
          onPress={() => router.push("/pro-clients")}
        />
      }
    />
  );

  if (rows === undefined) {
    return (
      <Screen>
        {header}
        <FiltersSkeleton />
        <ListRowsSkeleton rows={3} />
      </Screen>
    );
  }
  if (rows === null) {
    return (
      <Screen onRefresh={reload}>
        {header}
        <Notice tone="error">{t.error}</Notice>
      </Screen>
    );
  }
  const groups = quoteGroups(
    rows.map((q) => ({ ...q, chantierId: q.chantier_id, sentAt: q.sent_at })),
  );
  const { signRate, pendingCents } = quoteFigures(
    rows.map((q) => ({ status: q.status, totalTtcCents: q.total_ttc_cents, sentAt: q.sent_at })),
  );

  const row = (q: ArtisanQuote) => {
    const draft = q.status === "brouillon";
    const amount = q.line_count > 0 ? formatCents(q.total_ttc_cents) : undefined;
    const waiting = quoteAwaitsReply(q.status);
    // Nouvelle version demandée par le client : il attend, cela se dit.
    const asked = draft && groups.revising.has(q.chantier_id);
    const remindedAt = examples ? undefined : reminders?.[q.quote_id];
    const remindable =
      waiting &&
      remindedAt !== undefined &&
      quoteReminderState({ sentAt: q.sent_at, remindedAt }) !== "trop_tot";
    // Le groupe dit déjà « à envoyer », « en attente » ou « signé ».
    const status = asked
      ? { text: t.statuses.revision_demandee, tone: "warning" as const }
      : draft || waiting || q.status === "signe"
        ? undefined
        : { text: t.statuses[q.status], tone: QUOTE_STATUS_TONE[q.status] };
    return (
      <View key={q.quote_id}>
        <ListRow
          label={[t.openQuote(q.title), q.numero && `N° ${q.numero}`].filter(Boolean).join(", ")}
          onPressIn={
            draft ? undefined : () => prefetchChantier(q.chantier_id, q.title, q.client_name)
          }
          onPress={() => router.push(`/pro-chantier/${q.chantier_id}${draft ? "/devis" : ""}`)}
          leading={<MiniSheet signed={q.status === "signe"} />}
          title={q.title}
          detail={[
            q.client_name,
            draft && t.lineCount(q.line_count),
            draft && q.version > 1 && t.version(q.version),
            draft &&
              q.appointment_at &&
              t.visit(formatDayMonthNumeric(q.appointment_at), formatTime(q.appointment_at)),
            !draft && q.sent_at && t.sentDay(formatDayMonthAbbr(q.sent_at)),
            openingText(q),
          ]
            .filter(Boolean)
            .join(" · ")}
          badge={isExampleId(q.quote_id) ? <ExampleBadge /> : undefined}
          value={remindable ? undefined : amount}
          status={status}
          statusBelow
          valueBelow
        />
        {remindable ? (
          <View style={styles.remind}>
            <Text style={styles.amount}>{amount}</Text>
            <QuoteRemindButton quoteId={q.quote_id} sentAt={q.sent_at} remindedAt={remindedAt} />
          </View>
        ) : null}
      </View>
    );
  };
  // Recherche (F-491) : dans chaque groupe, les devis qui répondent ; tous sans recherche.
  const searching = query.trim() !== "";
  const found = <Q extends ArtisanQuote>(list: readonly Q[]) =>
    list.filter((q) =>
      matchesMoneyQuery(
        { texts: [q.client_name, q.numero, q.title], amountsCents: [q.total_ttc_cents] },
        query,
      ),
    );
  const open = [
    { title: t.filterToSend, rows: found(groups.toSend), cents: null },
    // Le total du groupe entier : pas pendant une recherche, qui n'en montre qu'une partie.
    { title: t.waiting, rows: found(groups.waiting), cents: searching ? null : pendingCents },
  ].filter((group) => group.rows.length > 0);
  const signed = found(groups.signed);
  const past = found(groups.past);

  return (
    <Screen onRefresh={reload}>
      {header}
      <Animated.View entering={reveal} style={styles.revealed}>
        <SectionHead title={t.title} detail={signRate === null ? null : t.signRate(signRate)}>
          <FicheButton
            label={fr.tabs.library}
            variant="secondary"
            icon={Layers}
            onPress={onLibrary}
          />
        </SectionHead>
        {rows.length === 0 ? <EmptyState illustration="devis">{t.emptySent}</EmptyState> : null}
        {rows.length >= MONEY_SEARCH_MIN ? (
          <ListSearch value={query} onChangeText={setQuery} placeholder={fr.proLists.searchMoney} />
        ) : null}
        {searching && open.length + signed.length + past.length === 0 ? (
          <Text style={styles.none}>{fr.proQuote.elite.pastQuotesNoMatch}</Text>
        ) : null}
        {open.map((group) => (
          <View key={group.title} style={styles.group}>
            <View style={styles.groupHead}>
              <Text role="heading" style={styles.groupTitle}>
                {group.title}
              </Text>
              {group.cents === null ? null : (
                <Text style={styles.groupTotal}>{formatCents(group.cents)}</Text>
              )}
            </View>
            <ListGroup>{group.rows.map(row)}</ListGroup>
          </View>
        ))}
        <FoldGroup>
          {signed.length > 0 ? (
            <Fold
              key={`signes-${searching}`}
              icon={FileCheck2}
              title={t.signed}
              detail={t.count(signed.length)}
              open={searching || open.length === 0 || signed.length <= SIGNED_OPEN}
              flush
            >
              <FoldLines>{signed.map(row)}</FoldLines>
            </Fold>
          ) : null}
          {past.length > 0 ? (
            <Fold
              key={`passes-${searching}`}
              icon={FileClock}
              title={t.past}
              detail={t.count(past.length)}
              open={searching}
              flush
            >
              <FoldLines>{past.map(row)}</FoldLines>
            </Fold>
          ) : null}
        </FoldGroup>
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  revealed: { gap: spacing(5) },
  none: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  group: { gap: spacing(3) },
  groupHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(3),
    paddingHorizontal: 2,
  },
  groupTitle: {
    flexShrink: 1,
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  groupTotal: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  // Sous la ligne d'un devis envoyé : son montant, aligné sur le titre, et « Relancer ».
  remind: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
    paddingLeft: spacing(4) + 38 + spacing(3),
    paddingRight: spacing(4),
    paddingBottom: spacing(3.5),
    backgroundColor: colors.surface,
  },
  amount: {
    fontFamily: font.display,
    fontSize: 17,
    letterSpacing: -0.3,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
});
