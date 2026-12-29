import {
  ArrowUpDown,
  BookOpen,
  CirclePlus,
  Files,
  Headset,
  Layers,
  type LucideIcon,
  Mic,
  Pencil,
  Percent,
  Plus,
  ShieldCheck,
  StickyNote,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View, type ViewInstance } from "react-native";
import type { QuoteSetting } from "@/components/pro/quote-settings";
import { fr } from "@/i18n/fr";
import { useAssistant } from "@/lib/assistant";
import { haptic } from "@/lib/haptics";
import { Tappable } from "@/ui";
import { useReveal } from "@/ui/reveal";
import { theme } from "@/ui/theme";

const t = fr.proQuote.add;
const { colors, font, radius, spacing } = theme;

const EXTRA_ICONS: Record<QuoteSetting, LucideIcon> = {
  discount: Percent,
  note: StickyNote,
  retention: ShieldCheck,
};

/**
 * « Ajouter » (F-455, ADR 0616), comme sur le site : trois façons d'écrire une ligne, et tout le
 * reste derrière « Partie, option, remise, note… ». Un lien disparaît quand ce qu'il ajoute est déjà
 * au devis.
 */
export function QuoteAdd({
  onDictate,
  onWorks,
  onLine,
  onSection,
  onOption,
  extras,
  onExtra,
  onTemplates,
  onCall,
  onArrange,
}: {
  onDictate: () => void;
  onWorks: () => void;
  onLine: () => void;
  onSection: () => void;
  onOption: () => void;
  /** Remise, note, retenue de garantie : seulement ce qui n'est pas encore au devis. */
  extras: readonly QuoteSetting[];
  onExtra: (extra: QuoteSetting) => void;
  onTemplates: () => void;
  /** Absent : pas dans la formule, ou l'appel est déjà en cours. */
  onCall?: () => void;
  /** Plusieurs lignes : les ranger. */
  onArrange?: () => void;
}) {
  const { name } = useAssistant();
  const [more, setMore] = useState(false);
  const box = useRef<ViewInstance>(null);
  const reveal = useReveal();
  useEffect(() => {
    if (!more) return;
    const timer = setTimeout(() => reveal(box.current), 80);
    return () => clearTimeout(timer);
  }, [more, reveal]);
  return (
    <View ref={box} role="group" aria-label={t.title} style={styles.box}>
      <Tappable
        role="button"
        aria-label={t.dictate}
        onPress={onDictate}
        scaleTo={0.985}
        style={[styles.pill, styles.dictate]}
      >
        <Mic size={21} color={colors.ink} />
        <Text style={styles.dictateText}>{t.dictate}</Text>
      </Tappable>
      <LineWays onWorks={onWorks} onLine={onLine} />
      {more ? (
        <View style={styles.extras}>
          <Extra icon={Layers} label={t.section} name={t.addSection} onPress={onSection} />
          <Extra icon={CirclePlus} label={t.option} name={t.addOption} onPress={onOption} />
          {extras.map((extra) => (
            <Extra
              key={extra}
              icon={EXTRA_ICONS[extra]}
              label={t.extras[extra]}
              onPress={() => onExtra(extra)}
            />
          ))}
          <Extra
            icon={Files}
            label={t.templates}
            name={fr.proQuote.elite.templates}
            onPress={onTemplates}
          />
          {onCall ? (
            <Extra
              icon={Headset}
              label={t.withAssistant(name)}
              name={fr.proQuote.conversation.open(name)}
              onPress={onCall}
            />
          ) : null}
          {onArrange ? (
            <Extra icon={ArrowUpDown} label={fr.proQuote.elite.arrange} onPress={onArrange} />
          ) : null}
        </View>
      ) : (
        <Tappable
          role="button"
          aria-expanded={false}
          aria-label={t.more}
          onPress={() => {
            haptic.select();
            setMore(true);
          }}
          scaleTo={0.98}
          style={styles.more}
        >
          <Plus size={20} color={colors.label} />
          <Text style={styles.moreText}>{t.more}</Text>
        </Tappable>
      )}
    </View>
  );
}

/** « Mes ouvrages » et « À la main », chacun la moitié de la rangée (devis, facture libre). */
export function LineWays({ onWorks, onLine }: { onWorks?: () => void; onLine: () => void }) {
  return (
    <View style={styles.pair}>
      {onWorks ? <Way icon={BookOpen} label={t.works} onPress={onWorks} /> : null}
      <Way icon={Pencil} label={t.byHand} onPress={onLine} />
    </View>
  );
}

function Way({
  icon: Icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  return (
    <Tappable
      role="button"
      aria-label={label}
      onPress={onPress}
      scaleTo={0.98}
      style={[styles.pill, styles.way]}
    >
      <Icon size={19} color={colors.foreground} />
      <Text style={styles.wayText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
        {label}
      </Text>
    </Tappable>
  );
}

function Extra({
  icon: Icon,
  label,
  name = label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  /** Nom complet pour les lecteurs d'écran, quand celui du lien est court. */
  name?: string;
  onPress: () => void;
}) {
  return (
    <Tappable role="button" aria-label={name} onPress={onPress} scaleTo={0.98} style={styles.extra}>
      <Icon size={19} color={colors["primary-strong"]} />
      <Text style={styles.extraText}>{label}</Text>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing(2.5) },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    borderRadius: radius.pill,
  },
  dictate: { gap: spacing(2.5), backgroundColor: colors["primary-soft"] },
  dictateText: { fontFamily: font.semibold, fontSize: 17, color: colors.ink },
  pair: { flexDirection: "row", gap: spacing(2.5) },
  way: {
    flex: 1,
    gap: spacing(2),
    paddingHorizontal: spacing(3),
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  wayText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  more: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: 46,
    paddingHorizontal: spacing(3),
  },
  moreText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 16, color: colors.label },
  extras: { flexDirection: "row", flexWrap: "wrap" },
  extra: {
    width: "50%",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    minHeight: 46,
    paddingHorizontal: spacing(2),
  },
  extraText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 16, color: colors.label },
});
