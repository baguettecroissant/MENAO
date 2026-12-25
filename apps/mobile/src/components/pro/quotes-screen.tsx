import { isExampleId, quoteAwaitsReply, quoteFigures, quoteOpeningState } from "@menao/core";
import { router } from "expo-router";
import { FilePlus, FileText, Layers, SlidersHorizontal } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import Animated from "react-native-reanimated";
import { EmptyState } from "@/components/empty-state";
import { FiguresSkeleton, FiltersSkeleton, ListRowsSkeleton } from "@/components/skeletons";
import { ExampleBadge } from "@/components/examples";
import { ListGroup, ListRow, listToneColors } from "@/components/list-kit";
import { Thumb } from "@/components/pro/live-kit";
import { FicheButton, FicheLink } from "@/components/pro/fiche-kit";
import { quoteOpeningText } from "@/components/pro/quote-opening-line";
import { MoneyActions, MoneyFigures } from "@/components/pro/money-kit";
import {
  QUOTE_GROUPS,
  QUOTE_STATUS_TONE,
  quoteGroup,
  type QuoteGroup,
} from "@/components/pro/quote-status";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { formatCents, formatDayMonthNumeric, formatTime } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { loadArtisanQuotes, type ArtisanQuote } from "@/lib/pro-documents";
import { loadChantierThumbs } from "@/lib/pro-money-ensemble";
import { prefetchChantier } from "@/lib/prefetch";
import { useExamplesActive } from "@/lib/examples";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Screen, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuotes;
const live = fr.proLiveMoney;
const { font, spacing } = theme;

/** État du devis en quelques mots, comme sur le site. */
function statusText(q: ArtisanQuote): string {
  if (q.status === "brouillon") {
    return [t.draft, t.lineCount(q.line_count), q.version > 1 ? t.version(q.version) : null]
      .filter(Boolean)
      .join(" · ");
  }
  if (q.status === "envoye" && q.sent_at) {
    return t.sentOn(formatDayMonthNumeric(q.sent_at), formatTime(q.sent_at));
  }
  return t.statuses[q.status];
}

/** « Ouvert … » ou « Devis pas encore ouvert » d'un devis envoyé (F-306), sinon rien. */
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
 * Compteurs par état (lot 101) : une pastille par état dans sa couleur ; un toucher ne garde que
 * les devis de cet état, un second les montre tous.
 */
function GroupChips({
  counts,
  value,
  onChange,
}: {
  counts: Record<QuoteGroup, number>;
  value: QuoteGroup | null;
  onChange: (value: QuoteGroup | null) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      role="tablist"
      aria-label={live.quoteGroupsLabel}
      style={styles.chips}
      contentContainerStyle={styles.chipsContent}
    >
      {QUOTE_GROUPS.map((group) => {
        const c = listToneColors(GROUP_TONE[group]);
        const active = value === group;
        return (
          <Pressable
            key={group}
            role="tab"
            aria-selected={active}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => {
              haptic.select();
              onChange(active ? null : group);
            }}
            style={[
              styles.chip,
              { backgroundColor: c.bg, borderColor: active ? c.fg : "transparent" },
            ]}
          >
            <Text style={[styles.chipText, { color: c.fg }]}>
              {live.quoteGroups[group](counts[group])}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const GROUP_TONE = {
  brouillon: QUOTE_STATUS_TONE.brouillon,
  envoye: QUOTE_STATUS_TONE.envoye,
  signe: QUOTE_STATUS_TONE.signe,
  refuse: QUOTE_STATUS_TONE.refuse,
} as const;

/** Brouillons d'abord, puis les plus récemment envoyés. */
const byRecent = (a: ArtisanQuote, b: ArtisanQuote) =>
  Number(b.status === "brouillon") - Number(a.status === "brouillon") ||
  (b.sent_at ?? b.updated_at).localeCompare(a.sent_at ?? a.updated_at);

/**
 * Devis de l'artisan, en lignes comme sur le site (ADR 0189) : chiffres clés (en attente de
 * signature, à envoyer, taux de signature, calculs de @menao/core), puis compteurs par état en
 * pastilles (lot 101, ADR 0443) et la liste, brouillons d'abord (vers la préparation du devis),
 * envoyés ensuite (vers le chantier), avec la vignette du chantier et une seule couleur par état.
 * Dans l'onglet Argent (ADR 0188), sous les onglets de l'argent (`switcher`).
 */
export function ArtisanQuotesScreen({
  switcher,
  onLibrary,
}: {
  switcher?: ReactNode;
  /** « Mes ouvrages » (ADR 0293), rangé dans Devis comme sur le site (ADR 0447). */
  onLibrary?: () => void;
}) {
  const [rows, reload] = useFocusData(loadArtisanQuotes, undefined, "tab:devis");
  const [thumbs] = useFocusData(loadChantierThumbs);
  const [group, setGroup] = useState<QuoteGroup | null>(null);
  const examples = useExamplesActive();
  // Squelette des lignes pendant le premier chargement, puis fondu (ADR 0192).
  const reveal = useReveal(rows !== undefined);

  if (rows === undefined) {
    return (
      <Screen>
        <TabHeader title={fr.tabs.money}>{switcher}</TabHeader>
        <FiguresSkeleton />
        <FiltersSkeleton />
        <ListRowsSkeleton rows={3} />
      </Screen>
    );
  }
  const counts: Record<QuoteGroup, number> = { brouillon: 0, envoye: 0, signe: 0, refuse: 0 };
  for (const q of rows ?? []) {
    const g = quoteGroup(q.status);
    if (g) counts[g] += 1;
  }
  const list = (rows ?? [])
    .filter((q) => (group ? quoteGroup(q.status) === group : true))
    .sort(byRecent);
  const figures = quoteFigures(
    (rows ?? []).map((q) => ({
      status: q.status,
      totalTtcCents: q.total_ttc_cents,
      sentAt: q.sent_at,
    })),
  );

  return (
    <Screen onRefresh={reload}>
      <TabHeader title={fr.tabs.money}>{switcher}</TabHeader>
      <Animated.View entering={reveal} style={styles.revealed}>
        {rows === null ? <Notice tone="error">{t.error}</Notice> : null}
        {rows ? (
          <MoneyFigures
            figures={[
              {
                label: t.figures.pending,
                value: formatCents(figures.pendingCents),
                hint: t.figures.pendingHint(figures.pendingCount),
              },
              {
                label: t.figures.toSend,
                value: String(figures.toSendCount),
                hint: t.figures.toSendHint,
              },
              {
                label: t.figures.signRate,
                value: figures.signRate === null ? t.figures.none : `${figures.signRate} %`,
                hint: t.figures.signRateHint,
              },
            ]}
          />
        ) : null}
        {onLibrary ? (
          <MoneyActions>
            {/* « Nouveau devis » pour un client de l'artisan (F-285, ADR 0480). */}
            {!examples ? (
              <FicheButton
                label={fr.proClients.newQuote}
                icon={FilePlus}
                grow="fit"
                onPress={() => router.push("/pro-clients")}
              />
            ) : null}
            <FicheButton
              label={fr.tabs.library}
              variant="secondary"
              icon={Layers}
              grow="fit"
              onPress={onLibrary}
            />
          </MoneyActions>
        ) : null}
        {/* « Mes réglages de devis » (lot 116) : prix, conditions (relances comprises) et document. */}
        {onLibrary && !examples ? (
          <FicheLink
            icon={SlidersHorizontal}
            label={fr.proQuoteSettings.title}
            onPress={() => router.push("/pro-reglages-devis")}
          />
        ) : null}
        {rows && rows.length > 0 ? (
          <GroupChips counts={counts} value={group} onChange={setGroup} />
        ) : null}
        {list.length === 0 ? (
          <EmptyState illustration="devis">{group ? live.emptyGroup : t.emptySent}</EmptyState>
        ) : (
          <ListGroup>
            {list.map((q) => (
              <ListRow
                key={q.quote_id}
                label={t.openQuote(q.title)}
                onPressIn={
                  q.status === "brouillon"
                    ? undefined
                    : () => prefetchChantier(q.chantier_id, q.title, q.client_name)
                }
                onPress={() =>
                  router.push(
                    q.status === "brouillon"
                      ? `/pro-chantier/${q.chantier_id}/devis`
                      : `/pro-chantier/${q.chantier_id}`,
                  )
                }
                title={q.title}
                detail={[
                  q.client_name,
                  q.numero && `N° ${q.numero}`,
                  q.status === "brouillon" && q.appointment_at
                    ? t.visit(formatDayMonthNumeric(q.appointment_at), formatTime(q.appointment_at))
                    : null,
                  openingText(q),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                badge={isExampleId(q.quote_id) ? <ExampleBadge /> : undefined}
                icon={{ icon: FileText, tone: QUOTE_STATUS_TONE[q.status] }}
                leading={
                  thumbs?.has(q.chantier_id) ? (
                    <Thumb
                      url={thumbs.get(q.chantier_id)?.url}
                      code={thumbs.get(q.chantier_id)?.tradeCode}
                      seed={q.chantier_id}
                      size={44}
                      radius={12}
                    />
                  ) : undefined
                }
                value={q.line_count > 0 ? formatCents(q.total_ttc_cents) : undefined}
                status={{ text: statusText(q), tone: QUOTE_STATUS_TONE[q.status] }}
                statusBelow
                valueBelow
              />
            ))}
          </ListGroup>
        )}
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  revealed: { gap: spacing(4) },
  chips: { marginHorizontal: -spacing(5), flexGrow: 0 },
  chipsContent: { gap: spacing(2), paddingHorizontal: spacing(5) },
  chip: {
    borderRadius: 999,
    borderWidth: 1.5,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.5),
  },
  chipText: { fontFamily: font.semibold, fontSize: 13 },
});
