import {
  attestationsProgress,
  guideSendSteps,
  nextGuideStep,
  type GuideStepKey,
} from "@menao/core";
import { router } from "expo-router";
import { Bell, Lock, ShieldCheck, UserRound, type LucideIcon } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ExamplesCard } from "@/components/examples";
import { DeskSheet, deskStyles, INK, withDesk } from "@/components/scene/desk";
import { Tape } from "@/components/scene/tape-bar";
import { fr } from "@/i18n/fr";
import {
  loadDossier,
  readyToSend,
  retryRegistry,
  submitDossier,
  type Dossier,
} from "@/lib/artisan-dossier";
import { dossierGuide, guideHref } from "@/lib/dossier-guide";
import { setExamplesActive } from "@/lib/examples";
import { useUnread } from "@/lib/unread";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Screen, ScreenSkeleton } from "@/ui";
import { theme } from "@/ui/theme";
import { FicheButton } from "./fiche-kit";
import { InscriptionList } from "./inscription-list";
import { HelpVideoCard } from "./onboarding-help";
import { SignupHelpBar } from "./signup-help";
import { StandOutCard } from "./stand-out-card";
import { TestBanner } from "./test-banner";

const t = fr.proInscription;
const d = fr.proDossier;
const { font, spacing } = theme;

/**
 * « Votre inscription » (F-444), comme sur le site (ADR 0376, F-348) : un seul parcours jusqu'à la
 * mise en ligne. Une liste dans l'ordre des étapes, un seul compteur, et en bas le même bouton que
 * dans les étapes. Le dossier part à l'équipe tout seul dès la charte, la pièce d'identité et la
 * fiche faites ; « Renvoyer » n'apparaît qu'après un refus ou une demande de compléments. Rien sur
 * la formule ni l'abonnement (règle 10).
 */
export const DossierScreen = withDesk(function DossierScreen() {
  const [dossier, reload] = useFocusData(loadDossier);

  // Contrôle au registre jamais abouti (ADR 0354) : relancé tout seul, puis le dossier est relu.
  const registryPending = dossier?.registryPending === true;
  useEffect(() => {
    if (!registryPending) return;
    void retryRegistry().then((retried) => (retried ? reload() : undefined));
  }, [registryPending, reload]);

  // Dossier complet resté en brouillon (étapes finies ailleurs) : il part tout de suite.
  const sending = useRef(false);
  const ready = dossier ? readyToSend(dossier) : false;
  const send = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    const failure = await submitDossier();
    sending.current = false;
    await reload();
    if (!failure) router.push("/pro-dossier-envoye");
  }, [reload]);
  useEffect(() => {
    if (ready) void send();
  }, [ready, send]);

  if (dossier === undefined) return <ScreenSkeleton header={<SignupHelpBar />} />;
  if (dossier === null) {
    return (
      <Screen header={<SignupHelpBar />} onRefresh={reload}>
        <Head />
        <Notice tone="error">{fr.errors.generic}</Notice>
      </Screen>
    );
  }
  return <Inscription dossier={dossier} reload={reload} />;
});

function Inscription({ dossier, reload }: { dossier: Dossier; reload: () => Promise<void> }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editable = dossier.status === "brouillon" || dossier.status === "refuse";
  const sent = dossier.status === "en_verification";
  const { steps, minutesLeft } = dossierGuide(dossier);
  const next = nextGuideStep(steps);
  const done = steps.filter((step) => step.done).length;
  const left = steps.length - done;
  const lastSendKey: GuideStepKey | null = sent
    ? (guideSendSteps(steps).at(-1)?.key ?? null)
    : null;
  const kbis = dossier.documents.some(
    (doc) => doc.type === "kbis" && doc.source === "registre" && doc.status === "valide",
  );

  async function resend() {
    setSending(true);
    setError(null);
    const failure = await submitDossier();
    setSending(false);
    if (failure) return setError(failure);
    router.push("/pro-dossier-envoye");
  }

  return (
    <Screen
      header={<SignupHelpBar />}
      onRefresh={reload}
      footer={
        <>
          <Text style={styles.note}>{next ? t.barLeft(left) : t.barDone}</Text>
          {next && next !== "formule" ? (
            <FicheButton
              label={t.continueWith(t.names[next])}
              tall
              onPress={() => router.push(guideHref(next))}
            />
          ) : (
            // Tout est fait de son côté : l'espace rempli d'exemples, en attendant (ADR 0184).
            <FicheButton
              label={fr.proExamples.dossierCard.open}
              tall
              onPress={() => setExamplesActive(true)}
            />
          )}
        </>
      }
    >
      <Head />
      {/* Compte d'essai (lot 82, ADR 0392) : tout remplir avec des données fictives. */}
      {editable && dossier.compteEssai ? <TestBanner onFilled={() => void reload()} /> : null}
      {dossier.status === "refuse" ? (
        <Notice tone="error">{d.refused(dossier.refusalReason)}</Notice>
      ) : null}
      {dossier.status === "brouillon" && dossier.refusalReason ? (
        <Notice tone="error">{d.complement(dossier.refusalReason)}</Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {editable && dossier.canSubmit && !readyToSend(dossier) ? (
        <DeskSheet style={styles.resend}>
          <Text style={styles.resendTitle}>{t.resendTitle}</Text>
          <FicheButton label={t.resend} onPress={() => void resend()} loading={sending} />
        </DeskSheet>
      ) : null}

      <View style={styles.progress}>
        <View style={styles.counter}>
          <Text style={styles.count}>{t.counter(done, steps.length)}</Text>
          {minutesLeft > 0 ? <Text style={styles.left}>{t.left(minutesLeft)}</Text> : null}
        </View>
        <View
          role="progressbar"
          aria-label={fr.proGuide.progressLabel}
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={done}
        >
          <Tape share={steps.length ? done / steps.length : 0} deep />
        </View>
      </View>

      <InscriptionList
        company={
          steps.some((step) => step.key === "entreprise")
            ? null
            : [dossier.standOut.preview.name, kbis ? t.kbisRegistry : null]
                .filter(Boolean)
                .join(" · ")
        }
        steps={steps}
        next={next}
        attestations={attestationsProgress(dossier.snapshot)}
        lastSendKey={lastSendKey}
      />

      {/* Dossier envoyé : l'espace rempli d'exemples, en attendant la validation (ADR 0184). */}
      {sent && next ? (
        <ExamplesCard
          title={fr.proExamples.dossierCard.title}
          text={fr.proExamples.dossierCard.text}
          action={fr.proExamples.dossierCard.open}
        />
      ) : null}

      {/* Facultatif, ouvert et mis en valeur (lot 81, ADR 0391) : rien ici ne retarde le dossier. */}
      <StandOutCard view={dossier.standOut} />

      {/* Comment se faire aider, tant que l'artisan n'a déposé aucune pièce. La vidéo de
          présentation montre la formule : elle reste sur le site (règle 10, ADR 0524). */}
      {editable && dossier.documents.every((doc) => doc.source === "registre") ? (
        <HelpVideoCard id="v16-aide" />
      ) : null}
      <OnFolderNote icon={Lock} text={`${d.privacy} ${t.nextHint}`} />
      <OnFolderNote icon={ShieldCheck} text={t.validation} strong />
    </Screen>
  );
}

/** Titre, notifications et compte (d'où l'on se déconnecte), écrits à même la chemise. */
function Head() {
  const { notifications } = useUnread();
  return (
    <View style={styles.head}>
      <Text role="heading" aria-level={1} style={styles.title}>
        {t.title}
      </Text>
      <Round
        icon={Bell}
        label={fr.notificationCenter.bell(notifications)}
        count={notifications}
        onPress={() => router.push("/notifications")}
      />
      <Round icon={UserRound} label={fr.proMe.title} onPress={() => router.push("/compte")} />
    </View>
  );
}

function Round({
  icon: Icon,
  label,
  count = 0,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  count?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="link"
      aria-label={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      <Icon size={20} color="#ffffff" />
      {count > 0 ? (
        <View style={styles.badge}>
          <Text allowFontScaling={false} style={styles.badgeText}>
            {count > 9 ? "9+" : count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function OnFolderNote({
  icon: Icon,
  text,
  strong = false,
}: {
  icon: LucideIcon;
  text: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.foot}>
      <Icon size={16} color="#ffffff" />
      <Text style={[styles.footText, strong ? styles.footStrong : deskStyles.whiteMuted]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  title: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -1.1,
    color: "#ffffff",
  },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  pressed: { opacity: 0.7 },
  badge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.danger,
  },
  badgeText: { fontFamily: font.bold, fontSize: 11, color: "#ffffff" },
  progress: { gap: spacing(2) },
  counter: { flexDirection: "row", justifyContent: "space-between", gap: spacing(4) },
  count: { fontFamily: font.bold, fontSize: 14, color: "#ffffff" },
  left: { fontFamily: font.semibold, fontSize: 14, color: "rgba(255, 255, 255, 0.88)" },
  resend: { gap: spacing(3), padding: spacing(5) },
  resendTitle: { fontFamily: font.semibold, fontSize: 16, color: INK.strong },
  foot: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2), paddingHorizontal: 4 },
  footText: { flex: 1, fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  footStrong: { fontFamily: font.medium, color: "#ffffff" },
  note: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    color: INK.muted,
  },
});
