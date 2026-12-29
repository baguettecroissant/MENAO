import { Info, Ruler } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import {
  excludedTenths,
  formatJobEuros,
  isOpenRange,
  jobRangeEffect,
  jobRangeLabel,
  rangeOf,
  snapRange,
  type JobRange,
  type JobRangePreview,
} from "@/lib/job-range";
import { loadJobRangePreview } from "@/lib/my-company";
import { theme } from "@/ui/theme";
import { FicheCard } from "./fiche-kit";
import { JobRangeSlider } from "./job-range-slider";
import { IconSquare } from "./tools-kit";

const t = fr.proTrades.jobRange;
const { colors, font, radius, spacing } = theme;

/** Délai avant de demander l'aperçu de la zone : pas d'appel à chaque cran pendant le glissé. */
const PREVIEW_DELAY_MS = 350;

/**
 * Carte « Taille de chantiers » de l'écran Métiers (F-334, ADR 0517), d'après la maquette
 * validée : titre avec icône, phrase d'explication, fourchette en grand, curseur à deux poignées
 * et phrase d'effet en direct, avec la part des demandes de la zone écartées (au moins 20
 * demandes). L'enregistrement se fait avec les métiers (« Enregistrer mes métiers »).
 */
export function JobRangeCard({
  range,
  onChange,
  error,
  bare = false,
}: {
  /** Fourchette en cours (état de l'écran, nouvel objet seulement quand elle change). */
  range: JobRange;
  onChange: (range: JobRange) => void;
  error?: string | null;
  /**
   * Inscription (F-473) : sans titre ni explication, l'écran les porte déjà ; sans part des
   * demandes écartées, qui demande un compte.
   */
  bare?: boolean;
}) {
  const { minIndex, maxIndex } = snapRange(range);
  const [preview, setPreview] = useState<JobRangePreview | null>(null);

  useEffect(() => {
    if (bare) return;
    let current = true;
    const timer = setTimeout(() => {
      void loadJobRangePreview(range).then((result) => {
        if (current) setPreview(result);
      });
    }, PREVIEW_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [range, bare]);

  const effect = jobRangeEffect(range);
  const tenths = isOpenRange(range) ? null : excludedTenths(preview);

  return (
    <FicheCard padding={4} gap={2.5}>
      {bare ? null : (
        <>
          <View style={styles.head}>
            <IconSquare icon={Ruler} tone="primary" size={34} />
            <Text role="heading" style={styles.title}>
              {t.title}
            </Text>
          </View>
          <Text style={styles.hint}>{t.hint}</Text>
        </>
      )}
      <View
        style={styles.values}
        accessible
        accessibilityLabel={`${t.title} : ${jobRangeLabel(range)}`}
      >
        <Text style={styles.word}>{t.from}</Text>
        <Text style={styles.amount}>{formatJobEuros(range.minCents)}</Text>
        <Text style={styles.word}>{t.to}</Text>
        <Text style={styles.amount}>{formatJobEuros(range.maxCents)}</Text>
      </View>
      <JobRangeSlider
        minIndex={minIndex}
        maxIndex={maxIndex}
        onChange={(lo, hi) => onChange(rangeOf(lo, hi))}
      />
      {effect.small ? (
        <View style={styles.effect} accessibilityLiveRegion="polite">
          <Info size={16} color={colors["primary-strong"]} style={styles.effectIcon} />
          <Text style={styles.effectText}>
            {effect.small[0]}
            <Text style={styles.bold}>{effect.small[1]}</Text>
            {effect.small[2]}
            {tenths !== null ? ` ${t.share(tenths)}` : null}
          </Text>
        </View>
      ) : null}
      {effect.big ? (
        <Text style={styles.hint} accessibilityLiveRegion="polite">
          {effect.big}
          {!effect.small && tenths !== null ? ` ${t.share(tenths)}` : null}
        </Text>
      ) : null}
      {!effect.small && !effect.big ? <Text style={styles.hint}>{t.all}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  title: { fontFamily: font.bold, fontSize: 17, color: colors.foreground },
  hint: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  values: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing(1.5),
    marginTop: spacing(1),
  },
  word: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  amount: { fontFamily: font.display, fontSize: 24, letterSpacing: -0.4, color: colors.foreground },
  effect: {
    flexDirection: "row",
    gap: spacing(2),
    paddingVertical: spacing(2.5),
    paddingHorizontal: spacing(3),
    borderRadius: radius.input,
    backgroundColor: colors["primary-softer"],
  },
  effectIcon: { marginTop: 2, flexShrink: 0 },
  effectText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.foreground,
  },
  bold: { fontFamily: font.bold },
  error: { fontFamily: font.semibold, fontSize: 13, color: colors.danger },
});
