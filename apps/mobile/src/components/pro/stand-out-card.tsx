import { displayPoints, type StandOutItem, type StandOutKey } from "@menao/core";
import { router, type Href } from "expo-router";
import {
  Camera,
  Check,
  GraduationCap,
  ImageIcon,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react-native";
import { Image, StyleSheet, Text, View } from "react-native";
import { CREAM, DeskProgress, deskStyles, PAGE } from "@/components/scene/desk";
import { fr } from "@/i18n/fr";
import type { StandOutView } from "@/lib/stand-out-view";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proDossier.standOut;
const { colors, font, spacing } = theme;

const ICONS: Record<StandOutKey, LucideIcon> = {
  image: ImageIcon,
  savoir_faire: GraduationCap,
  certifications: ShieldCheck,
  realisations: Camera,
};

const LINKS: Record<StandOutKey, Href> = {
  image: "/pro-profil-public",
  savoir_faire: "/pro-metiers",
  certifications: "/pro-metiers",
  realisations: "/pro-profil-public",
};

/**
 * « Pour vous démarquer » (lot 81, ADR 0391), comme sur le site : quatre atouts avec les points
 * du Score MENAO, la jauge, le budget minimum en ligne de réglage et l'aperçu de la fiche (F-476).
 */
export function StandOutCard({ view }: { view: StandOutView }) {
  const { summary, preview } = view;
  const remaining = displayPoints(summary.remaining);
  const share = summary.max > 0 ? summary.earned / summary.max : 0;
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <Text role="heading" style={styles.title}>
            {t.title}
          </Text>
          <Text style={styles.optional}>{t.optional}</Text>
        </View>
        <Text style={styles.lead}>{t.lead}</Text>
      </View>

      <View style={styles.gauge}>
        <Text style={styles.strong}>{t.score}</Text>
        <Text style={styles.gaugeText}>
          {remaining > 0 ? (
            <>
              {t.toWinBefore} <Text style={styles.bold}>{t.points(remaining)}</Text> {t.toWinAfter}
            </>
          ) : (
            t.allWon
          )}
        </Text>
        <DeskProgress share={share} tone="success" />
        <Text style={styles.note}>{t.scoreHint}</Text>
      </View>

      {summary.items.map((item) => (
        <Tile
          key={item.key}
          item={item}
          doneLabel={
            item.key === "realisations"
              ? t.photosDone(view.photoCount)
              : item.key === "certifications"
                ? t.certsDone(view.certificationCount)
                : t.items[item.key].done
          }
        />
      ))}

      <Tappable
        role="link"
        aria-label={`${t.budgetTitle}, ${t.modify}`}
        onPress={() => router.push("/pro-metiers")}
        style={[deskStyles.card, styles.budget]}
      >
        <SlidersHorizontal size={17} color={colors["muted-foreground"]} />
        <View style={styles.budgetText}>
          <Text style={styles.budgetTitle}>{t.budgetTitle}</Text>
          <Text style={styles.budgetHint}>
            {view.budgetLabel ? t.budgetSet(view.budgetLabel) : t.budgetAll}
          </Text>
        </View>
        <Text style={styles.modify}>{t.modify}</Text>
      </Tappable>

      <View style={[deskStyles.card, styles.preview]}>
        <Text style={styles.previewLabel}>{t.preview}</Text>
        <View style={styles.fiche}>
          <View style={styles.ficheHead}>
            {preview.imageUrl ? (
              <Image source={{ uri: preview.imageUrl }} style={styles.ficheImage} />
            ) : (
              <View style={[styles.ficheImage, styles.slotBox]} aria-label={t.previewImage}>
                <ImageIcon size={20} color={colors["muted-foreground"]} />
              </View>
            )}
            <View style={styles.ficheNames}>
              <Text style={styles.ficheName} numberOfLines={1}>
                {preview.name}
              </Text>
              <Text style={styles.ficheSub} numberOfLines={1}>
                {preview.subtitle}
              </Text>
            </View>
          </View>
          <View style={styles.badges}>
            <Badge label={preview.diplomaLabel} slot={t.slots.diploma} />
            <Badge label={preview.certificationLabel} slot={t.slots.certification} />
            <Badge
              label={preview.specialitesCount > 0 ? t.specialites(preview.specialitesCount) : null}
              slot={t.slots.specialites}
            />
          </View>
          <View style={styles.photos}>
            {[0, 1, 2].map((i) =>
              preview.photoUrls[i] ? (
                <Image
                  key={i}
                  source={{ uri: preview.photoUrls[i] }}
                  accessibilityLabel={t.previewPhoto(i + 1)}
                  style={styles.photo}
                />
              ) : (
                <View key={i} style={[styles.photo, styles.slotBox]}>
                  <Text style={styles.slotText}>{t.slots.photo}</Text>
                </View>
              ),
            )}
          </View>
          {preview.presentation ? (
            <Text style={styles.presentation} numberOfLines={2}>
              {preview.presentation}
            </Text>
          ) : null}
        </View>
        <Text style={styles.note}>{t.previewHint}</Text>
      </View>
    </View>
  );
}

function Badge({ label, slot }: { label: string | null; slot: string }) {
  return label ? (
    <Text style={[styles.badge, styles.badgeFilled]}>{label}</Text>
  ) : (
    <Text style={[styles.badge, styles.badgeSlot]}>{`+ ${slot}`}</Text>
  );
}

function Tile({ item, doneLabel }: { item: StandOutItem; doneLabel: string }) {
  const Icon = ICONS[item.key];
  const texts = t.items[item.key];
  const gain = displayPoints(item.gain);
  return (
    <View style={[deskStyles.card, styles.tile]}>
      <View style={styles.tileTop}>
        <Icon size={24} color={item.done ? colors.success : colors.primary} />
        {item.done ? (
          <Text style={[styles.pill, styles.pillDone]}>{t.gained(displayPoints(item.earned))}</Text>
        ) : gain > 0 ? (
          <Text style={styles.pill}>
            {item.key === "savoir_faire" ? t.upTo(gain) : t.points(gain)}
          </Text>
        ) : null}
      </View>
      <Text style={styles.tileTitle}>{texts.title}</Text>
      <Text style={styles.tileText}>{texts.text}</Text>
      <View style={styles.tileFoot}>
        {item.done ? (
          <>
            <View style={styles.doneLabel}>
              <Check size={14} strokeWidth={3} color={colors.success} />
              <Text style={styles.doneText}>{doneLabel}</Text>
            </View>
            <Tappable
              role="link"
              aria-label={`${t.modify} : ${texts.title}`}
              onPress={() => router.push(LINKS[item.key])}
            >
              <Text style={styles.modify}>{t.modify}</Text>
            </Tappable>
          </>
        ) : (
          <Tappable
            role="link"
            aria-label={`${texts.action} : ${texts.title}`}
            onPress={() => router.push(LINKS[item.key])}
            style={styles.action}
          >
            <Plus size={16} color={colors.foreground} />
            <Text style={styles.actionText}>{texts.action}</Text>
          </Tappable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing(3), paddingTop: spacing(2) },
  strong: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  bold: { fontFamily: font.bold, color: colors.foreground },
  note: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.label },
  head: { gap: spacing(1.5) },
  titleRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  title: {
    flexShrink: 1,
    fontFamily: font.display,
    fontSize: 24,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  lead: { fontFamily: font.regular, fontSize: 14.5, lineHeight: 21, color: colors.label },
  optional: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
  gauge: {
    gap: spacing(2),
    paddingVertical: spacing(4),
    paddingHorizontal: spacing(5),
    borderRadius: 24,
    backgroundColor: CREAM,
  },
  gaugeText: { fontFamily: font.regular, fontSize: 14, color: colors.label },
  preview: { gap: spacing(3), padding: spacing(5) },
  previewLabel: {
    fontFamily: font.semibold,
    fontSize: 13,
    color: colors["muted-foreground"],
  },
  fiche: { gap: spacing(2.5) },
  ficheHead: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  ficheImage: { width: 56, height: 56, borderRadius: 28 },
  ficheNames: { flex: 1, minWidth: 0, gap: 2 },
  ficheName: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  ficheSub: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  slotBox: { alignItems: "center", justifyContent: "center", backgroundColor: PAGE },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  badge: {
    overflow: "hidden",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    fontFamily: font.semibold,
    fontSize: 12.5,
  },
  badgeFilled: { backgroundColor: colors["primary-soft"], color: colors["primary-strong"] },
  badgeSlot: { backgroundColor: PAGE, color: colors["muted-foreground"] },
  photos: { flexDirection: "row", gap: 6 },
  photo: { flex: 1, height: 68, borderRadius: 16 },
  slotText: { fontFamily: font.regular, fontSize: 11.5, color: colors["muted-foreground"] },
  presentation: { fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: colors.label },
  tile: { gap: spacing(2.5), padding: spacing(4) },
  tileTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing(2.5),
  },
  pill: {
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors["primary-soft"],
    fontFamily: font.bold,
    fontSize: 12.5,
    color: colors["primary-strong"],
  },
  pillDone: { backgroundColor: colors["success-soft"], color: colors.success },
  tileTitle: {
    fontFamily: font.display,
    fontSize: 17,
    lineHeight: 21,
    letterSpacing: -0.2,
    color: colors.foreground,
  },
  tileText: { fontFamily: font.regular, fontSize: 13.5, lineHeight: 20, color: colors.label },
  tileFoot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2.5),
    paddingTop: spacing(1),
  },
  doneLabel: { flexDirection: "row", alignItems: "center", gap: 5 },
  doneText: { fontFamily: font.semibold, fontSize: 13, color: colors.success },
  modify: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  actionText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  budget: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: 14,
    paddingHorizontal: spacing(4),
  },
  budgetText: { flex: 1, minWidth: 0, gap: 1 },
  budgetTitle: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  budgetHint: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
});
