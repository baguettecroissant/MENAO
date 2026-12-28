import type { ChantierProfit, ChantierProfitLine } from "@menao/core";
import { router } from "expo-router";
import { CircleAlert, CircleCheck, Lock } from "lucide-react-native";
import { useCallback } from "react";
import { StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { formatProfitCents, loadChantierProfit } from "@/lib/chantier-profit";
import { useFocusData } from "@/lib/use-focus-data";
import { useNarrow } from "@/lib/use-narrow";
import { LinkText, Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proChantierProfit;
const { colors, font, spacing } = theme;

/** Couleurs de la maquette P115Chantier. */
const OVER = "#ea580c";
const TILE_GREY = "#eceae4";
const TRACK = "#ece8df";
const PLANNED = "#c9c4b6";
/** Pourcentage sur la tuile sombre « Marge réelle », puis dans la liste. */
const ON_DARK = { good: "#9fe3b8", low: "#fdba74", loss: "#fca5a5" };
const ON_LIGHT = { good: colors.success, low: OVER, loss: colors.danger };

const shareText = (profit: ChantierProfit, text: (percent: number) => string) =>
  profit.tone === "loss"
    ? t.loss
    : profit.marginPercent !== null
      ? text(profit.marginPercent)
      : null;

/**
 * « Rentabilité du chantier » sur la fiche du chantier de l'artisan (lot 115 B, F-301, ADR 0494,
 * maquette P115Chantier) : devis signé HT, dépenses HT, marge réelle, achats prévus au devis face
 * aux achats réels, et « Ajouter une dépense » pré-remplie sur ce chantier. Rien sans devis signé
 * ni sans droit « argent » (la base ne renvoie alors aucune ligne).
 */
export function ChantierProfitCard({ chantierId }: { chantierId: string }) {
  const [profit] = useFocusData(
    useCallback(() => loadChantierProfit(chantierId), [chantierId]),
    undefined,
    `rentabilite:${chantierId}`,
  );
  if (!profit) return null;
  const { planned } = profit;
  const share = shareText(profit, t.marginShare);
  return (
    <View style={styles.inLine}>
      <View style={styles.head}>
        <Text role="heading" aria-level={2} style={styles.title}>
          {t.title}
        </Text>
        <View style={styles.onlyYou}>
          <Lock size={12} color={colors["muted-foreground"]} />
          <Text style={styles.onlyYouText}>{t.onlyYou}</Text>
        </View>
      </View>
      <View style={styles.tiles}>
        <View style={styles.tileRow}>
          <Tile
            label={t.signedHt}
            value={formatProfitCents(profit.signedHtCents)}
            background={colors["primary-soft"]}
          />
          <Tile
            label={t.expensesHt(profit.expenseCount)}
            value={formatProfitCents(profit.expensesHtCents)}
            background={TILE_GREY}
          />
        </View>
        <Tile
          label={t.margin}
          value={formatProfitCents(profit.marginCents)}
          background={colors.ink}
          dark
          note={share}
          noteColor={ON_DARK[profit.tone]}
        />
      </View>
      {planned ? (
        <View style={styles.planned}>
          <View style={styles.plannedRow}>
            <Text style={styles.plannedLabel}>{t.planned}</Text>
            <Text style={styles.plannedValue}>{formatProfitCents(planned.plannedCents)}</Text>
          </View>
          <Bar share={planned.plannedShare} color={PLANNED} />
          <View style={styles.plannedRow}>
            <Text style={styles.plannedLabel}>{t.actual}</Text>
            <Text
              style={[
                styles.plannedValue,
                styles.bold,
                planned.direction === "over" && { color: OVER },
                planned.direction === "under" && { color: colors.success },
              ]}
            >
              {formatProfitCents(planned.actualCents)}
            </Text>
          </View>
          <Bar
            share={planned.actualShare}
            color={planned.direction === "over" ? OVER : colors.success}
          />
          {planned.direction === "over" ? (
            <View style={styles.gap}>
              <CircleAlert size={15} color={OVER} />
              <Text style={[styles.gapText, { color: OVER }]}>
                {t.over(formatProfitCents(planned.gapCents))}
              </Text>
            </View>
          ) : planned.direction === "under" ? (
            <View style={styles.gap}>
              <CircleCheck size={15} color={colors.success} />
              <Text style={[styles.gapText, { color: colors.success }]}>
                {t.under(formatProfitCents(planned.gapCents))}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <LinkText
        label={t.addExpense}
        onPress={() =>
          router.push({ pathname: "/pro-depense/nouvelle", params: { chantier: chantierId } })
        }
      />
    </View>
  );
}

function Tile({
  label,
  value,
  background,
  dark = false,
  note = null,
  noteColor,
}: {
  label: string;
  value: string;
  background: string;
  dark?: boolean;
  note?: string | null;
  noteColor?: string;
}) {
  const narrow = useNarrow();
  return (
    <View
      accessible
      accessibilityLabel={[label, value, note].filter(Boolean).join(", ")}
      style={[styles.tile, { backgroundColor: background }]}
    >
      <Text style={[styles.tileLabel, dark && { color: "#d9e1ff" }]} numberOfLines={2}>
        {label}
      </Text>
      <Text
        style={[styles.tileValue, narrow && styles.tileValueNarrow, dark && { color: "#fff" }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      {note ? <Text style={[styles.tileNote, { color: noteColor }]}>{note}</Text> : null}
    </View>
  );
}

function Bar({ share, color }: { share: number; color: string }) {
  const width = `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%` as const;
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width, backgroundColor: color }]} />
    </View>
  );
}

/**
 * « Marge de mes chantiers » dans l'onglet Argent (maquette P115Chantier, téléphone de droite) :
 * une ligne par chantier qui a des dépenses, marge et pourcentage du devis ; un toucher ouvre le
 * chantier.
 */
export function ChantierProfitListCard({ lines }: { lines: readonly ChantierProfitLine[] }) {
  if (lines.length === 0) return null;
  return (
    <View style={styles.list}>
      <Text role="heading" aria-level={2} style={styles.listTitle}>
        {t.listTitle}
      </Text>
      {lines.map((line) => {
        const amount = formatProfitCents(line.marginCents);
        const share = shareText(line, t.percent);
        return (
          <Tappable
            key={line.chantierId}
            role="link"
            aria-label={t.spoken(line.title, amount, share ?? "")}
            onPress={() => router.push(`/pro-chantier/${line.chantierId}`)}
            style={styles.line}
          >
            <View style={styles.lineText}>
              <Text style={styles.lineTitle} numberOfLines={1}>
                {line.title}
              </Text>
              <Text style={styles.lineSub} numberOfLines={1}>
                {t.line(line.clientName, line.expenseCount)}
              </Text>
            </View>
            <View style={styles.lineRight}>
              <Text style={styles.lineTitle}>{amount}</Text>
              {share ? (
                <Text style={[styles.lineShare, { color: ON_LIGHT[line.tone] }]}>{share}</Text>
              ) : null}
            </View>
          </Tappable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // À l'intérieur de la ligne « Argent » (F-455), sous l'échéancier.
  inLine: {
    gap: spacing(3.5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(4.5),
  },
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  title: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  onlyYou: { flexDirection: "row", alignItems: "center", gap: 4 },
  onlyYouText: { fontFamily: font.regular, fontSize: 12.5, color: colors["muted-foreground"] },
  tiles: { gap: spacing(2.5) },
  tileRow: { flexDirection: "row", gap: spacing(2.5) },
  tile: { flex: 1, gap: 2, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  tileLabel: { fontFamily: font.regular, fontSize: 12.5, color: colors.label },
  tileValue: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.6,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  tileValueNarrow: { fontSize: 19, letterSpacing: -0.5 },
  tileNote: { fontFamily: font.semibold, fontSize: 12.5 },
  planned: { gap: 6 },
  plannedRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing(3) },
  plannedLabel: { flexShrink: 1, fontFamily: font.regular, fontSize: 14, color: colors.label },
  plannedValue: {
    fontFamily: font.regular,
    fontSize: 14,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  bold: { fontFamily: font.bold },
  track: { height: 10, overflow: "hidden", borderRadius: 5, backgroundColor: TRACK },
  fill: { height: 10, borderRadius: 5 },
  gap: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  gapText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 13 },
  list: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 4,
  },
  listTitle: {
    fontFamily: font.bold,
    fontSize: 15,
    color: colors.foreground,
    paddingBottom: spacing(2),
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  lineText: { flex: 1, minWidth: 0 },
  lineTitle: {
    fontFamily: font.bold,
    fontSize: 14.5,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  lineSub: { fontFamily: font.regular, fontSize: 12.5, color: colors["muted-foreground"] },
  lineRight: { alignItems: "flex-end" },
  lineShare: { fontFamily: font.semibold, fontSize: 12 },
});
