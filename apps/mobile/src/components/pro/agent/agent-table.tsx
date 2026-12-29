import { agentTypography, type AgentTable } from "@menao/core";
import { ChevronDown } from "lucide-react-native";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";

const t = fr.proAgent.card.table;
const { colors, font, spacing } = theme;

/** Au-delà, la carte se déplie : la discussion reste lisible. */
const SHOWN = 4;

function Row({ row, first }: { row: AgentTable["lignes"][number]; first: boolean }) {
  const notes = [
    row.prix ? t.unit(row.quantite, row.prix) : row.quantite,
    row.option && t.option,
    row.source && t.source(row.source),
  ].filter(Boolean);
  return (
    <View accessible style={[styles.row, !first && styles.border]}>
      <View style={styles.what}>
        <Text style={[styles.name, row.moins && styles.muted]}>{agentTypography(row.nom)}</Text>
        <Text style={styles.note}>{agentTypography(notes.join(" · "))}</Text>
        {row.a_verifier ? <Text style={[styles.note, styles.warning]}>{t.toCheck}</Text> : null}
      </View>
      <Text style={row.total ? styles.total : [styles.note, styles.warning]}>
        {row.total ? `${row.moins ? "- " : ""}${row.total}` : t.toPrice}
      </Text>
    </View>
  );
}

/** Devis, facture ou avenant écrit par Manon (F-458, ADR 0620), ligne par ligne, avec ses totaux. */
export function AgentQuoteTable({ table }: { table: AgentTable }) {
  const { lignes, reste, totaux } = table;
  const [open, setOpen] = useState(lignes.length <= SHOWN + 1);
  const rows = open ? lignes : lignes.slice(0, SHOWN);
  return (
    <View style={styles.box}>
      {rows.map((row, at) => {
        const part = row.partie && row.partie !== rows[at - 1]?.partie ? row.partie : null;
        return (
          <Fragment key={at}>
            {part ? (
              <Text style={[styles.part, at > 0 && styles.border]}>{agentTypography(part)}</Text>
            ) : null}
            <Row row={row} first={at === 0 || part !== null} />
          </Fragment>
        );
      })}
      {open ? null : (
        <Pressable
          role="button"
          onPress={() => {
            haptic.select();
            setOpen(true);
          }}
          style={({ pressed }) => [styles.more, styles.border, pressed && styles.pressed]}
        >
          <Text style={styles.moreText}>{t.more(lignes.length + reste)}</Text>
          <ChevronDown size={16} color={colors["primary-strong"]} />
        </Pressable>
      )}
      {open && reste > 0 ? (
        <Text style={[styles.note, styles.rest, styles.border]}>{t.rest(reste)}</Text>
      ) : null}
      {totaux.length > 0 ? (
        <View style={[styles.totals, styles.border]}>
          {totaux.map(({ nom, valeur, fort }) => (
            <View key={nom} accessible style={styles.totalRow}>
              <Text style={[styles.sum, styles.sumName, fort && styles.sumStrong]}>
                {agentTypography(nom)}
              </Text>
              <Text style={[styles.sum, fort && styles.sumStrong]}>{valeur}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    paddingHorizontal: 14,
  },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing(3),
    paddingVertical: spacing(2),
  },
  what: { flex: 1 },
  name: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: colors.foreground },
  muted: { color: colors["muted-foreground"] },
  note: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  warning: { fontFamily: font.medium, color: colors.warning },
  total: {
    fontFamily: font.semibold,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  part: {
    paddingTop: 10,
    paddingBottom: 2,
    fontFamily: font.semibold,
    fontSize: 13,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  more: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: theme.touchTarget,
  },
  moreText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  pressed: { opacity: 0.7 },
  rest: { paddingVertical: spacing(2) },
  totals: { gap: 2, paddingVertical: 10 },
  totalRow: { flexDirection: "row", alignItems: "baseline", gap: spacing(3) },
  sum: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ["tabular-nums"],
    color: colors["muted-foreground"],
  },
  sumName: { flex: 1 },
  sumStrong: { fontFamily: font.bold, fontSize: 15, lineHeight: 22, color: colors.foreground },
});
