import type { GuideStep, GuideStepKey } from "@menao/core";
import { router, type Href } from "expo-router";
import {
  ArrowRight,
  Building2,
  Check,
  ChevronRight,
  Eye,
  FileCheck2,
  FileText,
  Hammer,
  IdCard,
  Lock,
  MapPin,
  Send,
  ShieldCheck,
  Store,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { CREAM, deskStyles } from "@/components/scene/desk";
import { fr } from "@/i18n/fr";
import { guideHref } from "@/lib/dossier-guide";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proInscription;
const { colors, font, spacing } = theme;

/** Étapes de l'application : la formule se choisit sur le site (règle 10). */
type AppStepKey = keyof typeof t.steps;
const inApp = (key: GuideStepKey): key is AppStepKey => key in t.steps;

const ICONS: Record<AppStepKey, LucideIcon> = {
  entreprise: Building2,
  metiers: Hammer,
  zone: MapPin,
  charte: FileCheck2,
  kbis: FileText,
  identite: IdCard,
  profil: Store,
  attestations: ShieldCheck,
  paiements: Wallet,
};

/**
 * La liste des étapes de l'inscription, comme sur le site (ADR 0376, F-476) : faites, celle à faire
 * maintenant en grand et en bleu, puis les suivantes.
 */
export function InscriptionList({
  company,
  steps,
  next,
  attestations,
  lastSendKey,
}: {
  /** Entreprise, métiers et zone faits à l'inscription : une ligne, pour les modifier. */
  company: string | null;
  steps: GuideStep[];
  next: GuideStepKey | null;
  attestations: { done: number; total: number };
  /** Dossier envoyé : dernière étape de l'envoi, sous laquelle on dit qu'il est transmis. */
  lastSendKey: GuideStepKey | null;
}) {
  return (
    <View style={styles.list}>
      {company === null ? null : (
        <DoneRow href="/pro-entreprise" title={t.company} hint={company} action={t.modify} />
      )}
      {steps.map(({ key, done, seconds }) => {
        if (!inApp(key)) return null;
        const texts = t.steps[key];
        const row = {
          href: guideHref(key),
          title: texts.title,
          hint:
            key === "attestations" && !done && attestations.done > 0
              ? t.count(attestations.done, attestations.total)
              : done
                ? texts.done
                : texts.todo,
        };
        const minutes = Math.ceil(seconds / 60);
        return (
          <View key={key} style={styles.list}>
            {done ? (
              <DoneRow {...row} action={key === "charte" ? t.reread : t.modify} />
            ) : key === next ? (
              <CurrentRow {...row} icon={ICONS[key]} minutes={minutes} next={t.names[key]} />
            ) : (
              <TodoRow {...row} icon={ICONS[key]} minutes={minutes} />
            )}
            {key === lastSendKey ? (
              <View style={styles.sent}>
                <Send size={16} color={colors.success} />
                <Text style={styles.sentText}>{t.sent}</Text>
              </View>
            ) : null}
          </View>
        );
      })}
      <View style={[styles.row, styles.online]}>
        <RoundIcon icon={Eye} />
        <View style={styles.texts}>
          <Text style={[styles.title, styles.muted]}>{t.online}</Text>
          <Text style={styles.hint}>{t.onlineHint}</Text>
        </View>
        <Lock size={16} color={colors["muted-foreground"]} />
      </View>
    </View>
  );
}

type RowProps = { href: Href; title: string; hint: string };

/** Pastille ronde d'une étape : son icône, ou la coche verte une fois faite. */
function RoundIcon({ icon: Icon, done = false }: { icon: LucideIcon; done?: boolean }) {
  return (
    <View aria-hidden style={[styles.round, done && styles.roundDone]}>
      <Icon size={20} strokeWidth={done ? 3 : 2} color={done ? colors.success : colors.label} />
    </View>
  );
}

function DoneRow({ href, title, hint, action }: RowProps & { action: string }) {
  return (
    <Tappable
      role="link"
      aria-label={`${title}, ${hint}, ${action}`}
      onPress={() => router.push(href)}
      style={[styles.row, styles.doneRow]}
    >
      <RoundIcon icon={Check} done />
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Text style={styles.action}>{action}</Text>
    </Tappable>
  );
}

function TodoRow({
  href,
  title,
  hint,
  icon,
  minutes,
}: RowProps & { icon: LucideIcon; minutes: number }) {
  return (
    <Tappable
      role="link"
      aria-label={`${title}, ${hint}`}
      onPress={() => router.push(href)}
      style={[styles.row, deskStyles.card]}
    >
      <RoundIcon icon={icon} />
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Text style={styles.minutes}>{t.minutes(minutes)}</Text>
      <ChevronRight size={16} color={colors["muted-foreground"]} />
    </Tappable>
  );
}

/** L'étape à faire maintenant : une grande carte bleue, qui s'ouvre d'un toucher n'importe où. */
function CurrentRow({
  href,
  title,
  hint,
  icon: Icon,
  minutes,
  next,
}: RowProps & { icon: LucideIcon; minutes: number; next: string }) {
  return (
    <Tappable
      role="link"
      aria-label={t.continueWith(next)}
      onPress={() => router.push(href)}
      style={styles.current}
    >
      <View style={styles.currentHead}>
        <View aria-hidden style={styles.currentIcon}>
          <Icon size={24} color="#ffffff" />
        </View>
        <View style={styles.texts}>
          <Text style={styles.currentLabel}>{t.current(minutes)}</Text>
          <Text style={styles.currentTitle}>{title}</Text>
          <Text style={styles.currentHint}>{hint}</Text>
        </View>
      </View>
      <View style={styles.currentButton}>
        <Text style={styles.currentButtonText}>{t.continue}</Text>
        <ArrowRight size={20} color={colors["primary-strong"]} />
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing(2.5) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  doneRow: { paddingVertical: spacing(1.5) },
  online: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: 24,
    borderColor: "rgba(60, 46, 16, 0.28)",
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: CREAM,
  },
  roundDone: { backgroundColor: colors["success-soft"] },
  texts: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  hint: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  muted: { color: colors["muted-foreground"] },
  action: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  minutes: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  current: {
    gap: spacing(4),
    padding: spacing(4.5),
    borderRadius: 28,
    backgroundColor: colors.primary,
    boxShadow: "0 22px 34px -18px rgba(72, 105, 246, 0.8)",
  },
  currentHead: { flexDirection: "row", alignItems: "center", gap: 14 },
  currentIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  currentLabel: { fontFamily: font.semibold, fontSize: 13, color: "#ffffff" },
  currentTitle: {
    marginTop: 1,
    marginBottom: 2,
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: "#ffffff",
  },
  currentHint: { fontFamily: font.regular, fontSize: 15, lineHeight: 20, color: "#ffffff" },
  currentButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
    height: 52,
    borderRadius: 26,
    backgroundColor: "#ffffff",
  },
  currentButtonText: {
    fontFamily: font.semibold,
    fontSize: 16,
    color: colors["primary-strong"],
  },
  sent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: colors["success-soft"],
  },
  sentText: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 14,
    lineHeight: 19,
    color: colors.success,
  },
});
