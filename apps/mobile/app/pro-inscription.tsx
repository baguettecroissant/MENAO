import {
  ARTISAN_SIGNUP_STEPS,
  firstOpenSignupStep,
  signupPending,
  signupStepDone,
  type ArtisanSignupDraft,
  type ArtisanSignupStep,
  type SentSignup,
} from "@menao/core";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeInLeft, FadeInRight } from "react-native-reanimated";
import {
  AccountStep,
  EMPTY_ACCOUNT_ENTRY,
  type AccountEntry,
} from "@/components/pro-signup/account-step";
import { CodeStep } from "@/components/pro-signup/code-step";
import { CompanyStep } from "@/components/pro-signup/company-step";
import { SizeStep } from "@/components/pro-signup/size-step";
import { TradesStep } from "@/components/pro-signup/trades-step";
import { ZoneStep } from "@/components/pro-signup/zone-step";
import { FicheButton, FicheTag } from "@/components/pro/fiche-kit";
import { GuestHelpButton } from "@/components/pro/signup-help";
import { PencilTick } from "@/components/scene/pencil-tick";
import { SceneScreen } from "@/components/scene/scene-screen";
import { isSunny, SignupArt, signupStrip, type SignupScene } from "@/components/scene/signup-arts";
import { TapeBar } from "@/components/scene/tape-bar";
import { TapeSteps } from "@/components/scene/tape-steps";
import { TopBar } from "@/components/top-bar";
import { fr } from "@/i18n/fr";
import {
  clearSignupDraft,
  isSiretRegistered,
  loadProviderName,
  loadSignupDraft,
  saveSignupDraft,
} from "@/lib/artisan-signup";
import { signOut } from "@/lib/auth";
import { OPEN_RANGE } from "@/lib/job-range";
import { goBack } from "@/lib/navigation";
import { useTrades } from "@/lib/trades";
import { useSession } from "@/lib/session";
import { LinkText, Notice, Screen } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proSignup;
const { colors, font, spacing } = theme;

type Step = "intro" | ArtisanSignupStep | "code";
/** La photo de chaque étape, comme sur le site. */
const SCENE_OF: Record<Step, SignupScene> = {
  intro: "bag",
  metiers: "tools",
  taille: "tools",
  entreprise: "plate",
  zone: "map",
  compte: "key",
  code: "letter",
};
type Identity = { firstName: string; lastName: string };

/**
 * Inscription artisan dans l'application (ADR 0113), comme sur le site (ADR 0110) : une question
 * par écran, bouton principal en bas, choix gardés sur le téléphone. Après Google ou Apple, le
 * compte se finalise ici. Jamais d'abonnement dans l'application (règle 10). Même habillage que le
 * site (F-348, F-444) : une photo par étape derrière l'heure, la feuille crème, le mètre qui se
 * déroule, bouton collé en bas.
 */
export default function ArtisanSignupScreen() {
  const { session, signedIn, role } = useSession();
  const trades = useTrades();
  const [draft, setDraft] = useState<ArtisanSignupDraft | null>(null);
  const { width } = useWindowDimensions();
  // `back` : l'étape arrive de la gauche.
  const [{ step, back: backwards }, setShown] = useState<{ step: Step; back: boolean }>({
    step: "intro",
    back: false,
  });
  const setStep = (next: Step, back = false) => setShown({ step: next, back });
  // Compte tapé et dernier envoi du code : en mémoire seulement (mot de passe, ADR 0529).
  const [entry, setEntry] = useState<AccountEntry>(EMPTY_ACCOUNT_ENTRY);
  const [sent, setSent] = useState<SentSignup | null>(null);
  const [oauth, setOauth] = useState<Identity | null>(null);
  // Entreprise déjà inscrite (ADR 0175) : SIRET déjà rattaché à un compte MENAO.
  const [takenSiret, setTakenSiret] = useState<string | null>(null);
  const siret = draft?.company?.siret ?? null;
  useEffect(() => {
    if (!siret) return;
    let active = true;
    isSiretRegistered(siret)
      .then((registered) => active && setTakenSiret(registered ? siret : null))
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [siret]);
  const siretTaken = siret !== null && takenSiret === siret;
  const pending = signedIn && signupPending(session?.user.app_metadata);
  // Déjà artisan (compte existant retrouvé avec Google ou Apple, par exemple) : son espace.
  const alreadyArtisan =
    signedIn && !pending && (role === "artisan" || role === "artisan_en_attente");

  useEffect(() => {
    if (alreadyArtisan) router.replace("/pro");
  }, [alreadyArtisan]);

  useEffect(() => {
    let active = true;
    loadSignupDraft().then((saved) => {
      if (active) setDraft(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  // Compte Google ou Apple à finaliser (retour du fournisseur, ou réouverture de l'application).
  useEffect(() => {
    if (!pending || !draft || oauth) return;
    let active = true;
    loadProviderName().then((identity) => {
      if (!active) return;
      setOauth(identity);
      setShown({ step: firstOpenSignupStep(draft), back: false });
    });
    return () => {
      active = false;
    };
  }, [pending, draft, oauth]);

  if (draft === null || (pending && oauth === null) || alreadyArtisan) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  // Compte client déjà en service : il ne devient pas un compte pro.
  if (signedIn && !pending) {
    return (
      <Screen header={<TopBar />}>
        <Notice tone="info">{t.account.clientAccount}</Notice>
        <LinkText
          label={t.account.notYou}
          onPress={async () => {
            await signOut();
          }}
        />
      </Screen>
    );
  }

  const current = draft;
  const steps: Step[] = oauth ? [...ARTISAN_SIGNUP_STEPS] : [...ARTISAN_SIGNUP_STEPS, "code"];
  const index = steps.indexOf(step);

  function update(patch: Partial<ArtisanSignupDraft>) {
    const next = { ...current, ...patch };
    setDraft(next);
    void saveSignupDraft(next);
  }

  function back() {
    if (step === "intro") return goBack();
    const previous = index > 0 ? steps[index - 1] : oauth ? null : "intro";
    if (previous) setStep(previous, true);
  }

  async function finish() {
    await clearSignupDraft();
    router.replace("/pro-bienvenue");
  }

  const started = signupStepDone("metiers", current);
  const footer =
    step === "intro" ? (
      <FicheButton
        label={started ? t.intro.resume : t.intro.start}
        tall
        onPress={() => setStep(started ? firstOpenSignupStep(current) : "metiers")}
      />
    ) : step !== "compte" && step !== "code" ? (
      <FicheButton
        tall
        label={
          step === "metiers" && current.tradeCodes.length
            ? t.trades.continue(current.tradeCodes.length)
            : t.continue
        }
        disabled={
          (step !== "taille" && !signupStepDone(step, current)) ||
          (step === "entreprise" && siretTaken)
        }
        onPress={() => {
          // Laissée telle quelle : tous les chantiers, et l'étape est faite.
          if (step === "taille" && !current.jobRange) update({ jobRange: { ...OPEN_RANGE } });
          const next = steps[index + 1];
          if (next) setStep(next);
        }}
      />
    ) : undefined;

  const scene = SCENE_OF[step];
  return (
    <SceneScreen
      logo={false}
      strip={signupStrip(width)}
      sunny={isSunny(scene)}
      back={!(oauth && step === "metiers")}
      onBack={back}
      right={<GuestHelpButton />}
      art={(box) => <SignupArt box={box} scene={scene} draft={current} />}
      footer={footer}
      page={step}
    >
      {step === "intro" ? <Intro /> : null}
      {index >= 0 ? (
        <TapeBar
          label={t.progressLabel}
          step={index + 1}
          total={steps.length}
          text={t.progress(index + 1, steps.length)}
        />
      ) : null}
      {step !== "intro" ? (
        <Animated.View
          key={step}
          entering={(backwards ? FadeInLeft : FadeInRight).duration(380)}
          style={styles.panel}
        >
          {step === "metiers" ? (
            <TradesStep
              trades={trades}
              selected={current.tradeCodes}
              onChange={(tradeCodes) => update({ tradeCodes })}
            />
          ) : null}
          {step === "taille" ? (
            <SizeStep range={current.jobRange} onChange={(jobRange) => update({ jobRange })} />
          ) : null}
          {step === "entreprise" ? (
            <CompanyStep draft={current} update={update} taken={siretTaken} />
          ) : null}
          {step === "zone" ? <ZoneStep draft={current} update={update} /> : null}
          {step === "compte" ? (
            <AccountStep
              draft={current}
              oauth={oauth}
              entry={entry}
              onEntry={(patch) => setEntry((typed) => ({ ...typed, ...patch }))}
              sent={sent}
              onCodeSent={(signup) => {
                setSent(signup);
                setStep("code");
              }}
              onProfileInvalid={() => setStep(firstOpenSignupStep(current), true)}
              onDone={finish}
            />
          ) : null}
          {step === "code" && sent ? (
            <CodeStep
              email={sent.email}
              password={sent.password}
              onVerified={finish}
              onChangeEmail={() => setStep("compte", true)}
            />
          ) : null}
        </Animated.View>
      ) : null}
    </SceneScreen>
  );
}

function Intro() {
  return (
    <>
      <View style={styles.intro}>
        <FicheTag text={t.intro.eyebrow} tone="primary" />
        <Text role="heading" aria-level={1} style={styles.title}>
          {t.intro.title.replace(/ (\S+)$/, "\u00a0$1")}
        </Text>
        <Text style={styles.lead}>{t.intro.lead}</Text>
      </View>
      <TapeSteps items={t.intro.phases} />
      <View style={styles.trust}>
        <PencilTick delay={900} />
        <Text style={styles.trustText}>{t.intro.trust}</Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  intro: { gap: spacing(3) },
  panel: { gap: spacing(5), paddingTop: spacing(1) },
  title: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 35,
    letterSpacing: -1,
    color: colors.foreground,
  },
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  trust: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  trustText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.label,
  },
});
