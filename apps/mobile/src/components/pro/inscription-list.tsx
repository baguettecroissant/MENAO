import type { GuideStep, GuideStepKey } from "@menao/core";
import { router, type Href } from "expo-router";
import { ChevronRight, Eye, Lock, Send } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { DeskSheet, INK, PENCIL } from "@/components/scene/desk";
import { DashRule, PencilBox, PencilFrame } from "@/components/scene/pencil";
import { fr } from "@/i18n/fr";
import { guideHref } from "@/lib/dossier-guide";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proInscription;
const { colors, font, spacing } = theme;

/** Étapes de l'application : la formule se choisit sur le site (règle 10). */
type AppStepKey = keyof typeof t.steps;
const inApp = (key: GuideStepKey): key is AppStepKey => key in t.steps;

/**
 * La liste des étapes de l'inscription (F-444), comme sur le site (ADR 0376, F-348) : une feuille
 * tenue par une pince de laiton, les étapes faites cochées au crayon, la prochaine entourée.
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
  /** Dossier envoyé : dernière étape de l'envoi, sous laquelle tombe le tampon. */
  lastSendKey: GuideStepKey | null;
}) {
  return (
    <DeskSheet clip style={styles.list}>
      {company === null ? null : (
        <>
          <Row
            index={0}
            href="/pro-entreprise"
            state="done"
            title={t.company}
            hint={company}
            action={t.modify}
          />
          <DashRule />
        </>
      )}
      {steps.map((step, i) => {
        if (!inApp(step.key)) return null;
        const texts = t.steps[step.key];
        const hint =
          step.key === "attestations" && !step.done && attestations.done > 0
            ? t.count(attestations.done, attestations.total)
            : step.done
              ? texts.done
              : texts.todo;
        return (
          <View key={step.key}>
            <Row
              index={i + 1}
              number={i + 1}
              href={guideHref(step.key)}
              state={step.done ? "done" : step.key === next ? "now" : "todo"}
              title={step.done ? `${i + 1} · ${texts.title}` : texts.title}
              hint={hint}
              minutes={Math.ceil(step.seconds / 60)}
              action={step.key === "charte" ? t.reread : t.modify}
            />
            {step.key === lastSendKey ? (
              <View style={styles.sent}>
                <Send size={16} color={colors.success} />
                <Text style={styles.sentText}>{t.sent}</Text>
              </View>
            ) : null}
            <DashRule />
          </View>
        );
      })}
      <View style={styles.row}>
        <PencilBox index={steps.length + 1}>
          <Eye size={14} color={INK.muted} />
        </PencilBox>
        <View style={styles.texts}>
          <Text style={[styles.title, styles.muted]}>{t.online}</Text>
          <Text style={styles.hint}>{t.onlineHint}</Text>
        </View>
        <Lock size={16} color={INK.muted} />
      </View>
    </DeskSheet>
  );
}

function Row({
  index,
  number,
  href,
  state,
  title,
  hint,
  minutes = 0,
  action,
}: {
  index: number;
  number?: number;
  href: Href;
  state: "done" | "now" | "todo";
  title: string;
  hint: string;
  minutes?: number;
  action: string;
}) {
  const now = state === "now";
  const end: ReactNode =
    state === "done" ? (
      <Text style={styles.action}>{action}</Text>
    ) : (
      <ChevronRight size={now ? 20 : 16} color={now ? PENCIL : INK.muted} />
    );
  return (
    <Tappable
      role="link"
      aria-label={state === "done" ? `${title}, ${hint}, ${action}` : `${title}, ${hint}`}
      onPress={() => router.push(href)}
      style={[styles.row, now && styles.now]}
    >
      {now ? <PencilFrame /> : null}
      <PencilBox index={index} done={state === "done"} now={now}>
        {number}
      </PencilBox>
      <View style={styles.texts}>
        {now ? <Text style={styles.current}>{t.current(minutes)}</Text> : null}
        <Text style={[styles.title, now && styles.titleNow]}>{title}</Text>
        <Text style={[styles.hint, now && styles.hintNow]}>{hint}</Text>
      </View>
      {end}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  list: { paddingTop: spacing(7), paddingBottom: spacing(1.5), paddingHorizontal: spacing(4) },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: spacing(3) },
  now: {
    marginVertical: 14,
    marginHorizontal: -4,
    paddingVertical: 14,
    paddingHorizontal: spacing(2),
  },
  texts: { flex: 1, minWidth: 0 },
  current: {
    marginBottom: 2,
    fontFamily: font.bold,
    fontSize: 11,
    letterSpacing: 0.55,
    textTransform: "uppercase",
    color: PENCIL,
  },
  title: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: INK.strong },
  titleNow: { fontFamily: font.bold },
  hint: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: INK.muted },
  hintNow: { color: INK.label },
  muted: { color: INK.muted },
  action: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  sent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: spacing(3),
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderRadius: 6,
    borderColor: colors.success,
    transform: [{ rotate: "-0.6deg" }],
  },
  sentText: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 14,
    lineHeight: 19,
    color: colors.success,
  },
});
