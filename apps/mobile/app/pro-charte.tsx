import {
  CHARTER_RULES,
  CHARTER_RULE_COUNT,
  CHARTER_SECTIONS,
  CHARTER_TEXT,
  CHARTER_VERSION,
  ENGAGEMENT_TEXT,
  ENGAGEMENT_VERSION,
  isValidSiret,
  normalizeSiret,
} from "@menao/core";
import { charterAcceptanceSchema } from "@menao/validation";
import { router } from "expo-router";
import { ArrowDown, Hand } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import {
  CharterHero,
  CheerSection,
  EngagementSheet,
  MarginSheet,
  Pile,
  PrincipleCard,
  PromisesSheet,
  Seal,
  SectionSheet,
} from "@/components/pro/charter-parts";
import { StepsBar } from "@/components/pro/dossier-kit";
import { FicheButton } from "@/components/pro/fiche-kit";
import { SignaturePad } from "@/components/pro/signature-pad";
import { SignupHelpBar } from "@/components/pro/signup-help";
import { HelpVideoCard } from "@/components/pro/onboarding-help";
import { ToolField } from "@/components/pro/tools-kit";
import { DeskSheet, INK, withDesk } from "@/components/scene/desk";
import { DashRule, PencilCheck } from "@/components/scene/pencil";
import { fr } from "@/i18n/fr";
import { loadDossier } from "@/lib/artisan-dossier";
import { openNextStep } from "@/lib/dossier-guide";
import {
  loadCharterState,
  signCharter,
  type CharterAcceptanceRow,
  type CharterState,
} from "@/lib/charter";
import { useSession } from "@/lib/session";
import { useFocusData } from "@/lib/use-focus-data";
import {
  Notice,
  Screen,
  ScreenSkeleton,
  type ScreenScrollMetrics,
  type ScreenScrollSource,
} from "@/ui";
import { theme } from "@/ui/theme";
import { haptic } from "@/lib/haptics";

const t = fr.proCharter;
const T = CHARTER_TEXT;
const { colors, font, spacing } = theme;
const PARIS = "Europe/Paris";

/**
 * Charte qualité pour un artisan déjà inscrit (ADR 0109), comme `/pro/charte` sur le site :
 * l'espace artisan (app/pro/_layout.tsx) y renvoie tant que la version en vigueur n'est pas
 * signée. Même texte (packages/core), même contrôle (charterAcceptanceSchema) et même
 * enregistrement (accept_artisan_charter) qu'à l'inscription sur le site (ADR 0104). Lecture
 * partie par partie (ADR 0374) : neuf écrans, le bouton du bas fait avancer. Des feuilles posées
 * sur la chemise du dossier (F-444), à tout moment : la charte est un document qu'on signe.
 */
export default withDesk(CharterScreen, { always: true });

function CharterScreen() {
  const [state, reload] = useFocusData(loadCharterState);
  if (state === undefined) return <ScreenSkeleton />;
  if (state === null) {
    return (
      <Screen onRefresh={reload}>
        <Notice tone="error">{t.error}</Notice>
      </Screen>
    );
  }
  if (state.status === "signee") return <CharterSigned acceptance={state.acceptance} />;
  return <CharterForm defaults={state.defaults} onSigned={reload} />;
}

const PARTS = CHARTER_SECTIONS.length;
// Après les parties de la charte : ce que MENAO promet, l'engagement, la signature.
const PROMISES = PARTS;
const ENGAGEMENT = PARTS + 1;
const SIGNATURE = PARTS + 2;
const SCREENS = PARTS + 3;
const SCREEN_NAMES = [
  ...CHARTER_SECTIONS.map((section) => section.title.split(" :")[0] ?? section.title),
  t.promisesShort,
  t.engagementShort,
  t.signatureShort,
];
/** Marge sous laquelle le bas de l'écran compte comme atteint. */
const END_MARGIN = 32;
/** Le temps de voir les règles se cocher et la feuille partir (F-348). */
const TICKING_MS = 720;

/**
 * Charte à lire et signer, une partie par écran comme sur le site (ADR 0373, 0374) : le texte de
 * la charte V5 est inchangé, le bouton du bas fait défiler (« Lire la suite ») puis accepte la
 * partie. Suivent ce que MENAO promet, l'engagement (ADR 0117), puis la signature. Les 25 numéros
 * de règles sont envoyés avec la signature, comme avant.
 */
function CharterForm({
  defaults,
  onSigned,
}: {
  defaults: Extract<CharterState, { status: "a_signer" }>["defaults"];
  onSigned: () => void;
}) {
  const { role } = useSession();
  const signup = role === "artisan_en_attente";
  const [screen, setScreen] = useState(0);
  // Parties acceptées, dans l'ordre : les règles des `accepted` premières parties.
  const [accepted, setAccepted] = useState(0);
  const [name, setName] = useState(defaults.name);
  const [company, setCompany] = useState(defaults.company);
  const [siret, setSiret] = useState(defaults.siret);
  // Nom, entreprise et SIRET déjà connus : un récapitulatif, « Modifier » rouvre les champs.
  const [editing, setEditing] = useState(
    defaults.name.trim().length < 2 ||
      !defaults.company.trim() ||
      !isValidSiret(normalizeSiret(defaults.siret)),
  );
  const [signature, setSignature] = useState("");
  const [agree, setAgree] = useState(false);
  const [engagement, setEngagement] = useState(false);
  const [tried, setTried] = useState(false);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Fin de l'écran atteinte : « Lire la suite » devient le bouton qui accepte.
  const [atEnd, setAtEnd] = useState(false);
  // Règles en train d'être cochées, juste avant la feuille suivante.
  const [ticking, setTicking] = useState(false);
  const turn = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(turn.current), []);
  const reduced = useReducedMotion();
  const scroller = useRef<ScrollViewInstance>(null);
  const metrics = useRef<ScreenScrollMetrics>({ offset: 0, viewport: 0, content: 0 });
  // Après un changement d'écran, on attend la hauteur du nouveau contenu avant de juger.
  const armed = useRef(false);

  const reachedEnd = (m: ScreenScrollMetrics) =>
    m.viewport > 0 && m.content > 0 && m.offset + m.viewport >= m.content - END_MARGIN;

  function onMetrics(m: ScreenScrollMetrics, source: ScreenScrollSource) {
    metrics.current = m;
    if (source === "content") armed.current = true;
    if (armed.current && reachedEnd(m)) setAtEnd(true);
  }

  function go(next: number) {
    clearTimeout(turn.current);
    setTicking(false);
    armed.current = false;
    setAtEnd(false);
    setTried(false);
    // Le tracé ne survit pas au changement d'écran : il sera refait.
    if (screen === SIGNATURE) setSignature("");
    setScreen(next);
    scroller.current?.scrollTo({ y: 0, animated: false });
  }

  const section = CHARTER_SECTIONS[screen];
  const sectionAccepted = screen < accepted;
  const nextName = SCREEN_NAMES[screen + 1];
  const reading = screen <= ENGAGEMENT && !atEnd && !sectionAccepted;

  function advance() {
    if (ticking) return;
    if (reading) {
      armed.current = true;
      const m = metrics.current;
      if (reachedEnd(m)) return setAtEnd(true);
      scroller.current?.scrollTo({ y: m.offset + m.viewport * 0.7, animated: true });
      return;
    }
    if (screen < PARTS) setAccepted((n) => Math.max(n, screen + 1));
    if (screen === ENGAGEMENT) setEngagement(true);
    if (screen < PARTS && !sectionAccepted && !reduced) {
      setTicking(true);
      turn.current = setTimeout(() => go(screen + 1), TICKING_MS);
      return;
    }
    go(screen + 1);
  }

  const rulesLeft = CHARTER_SECTIONS.slice(accepted).flatMap((s) => s.rules).length;
  const identityMissing =
    name.trim().length < 2 || !company.trim() || !isValidSiret(normalizeSiret(siret));
  // Ce qui manque, en une phrase, comme sur le site ; affiché après un premier essai, et mis à
  // jour à chaque changement.
  const gaps = [
    rulesLeft > 0 ? t.missing.rules(rulesLeft) : null,
    name.trim().length < 2 ? t.missing.name : null,
    company.trim() ? null : t.missing.company,
    isValidSiret(normalizeSiret(siret)) ? null : t.missing.siret,
    signature ? null : t.missing.signature,
    engagement ? null : t.missing.engagement,
    agree ? null : t.missing.agree,
  ].filter(Boolean);
  const missing = tried && gaps.length > 0 ? `${t.missingPrefix}${gaps.join(", ")}.` : invalid;

  async function submit() {
    setTried(true);
    if (identityMissing) setEditing(true);
    if (gaps.length > 0) return;
    const parsed = charterAcceptanceSchema.safeParse({
      version: CHARTER_VERSION,
      rules: CHARTER_RULES.map((rule) => rule.code),
      name,
      company,
      siret,
      signature,
      agree,
      engagementVersion: ENGAGEMENT_VERSION,
      engagement,
    });
    if (!parsed.success) return setInvalid(parsed.error.issues[0]?.message ?? fr.errors.generic);
    setInvalid(null);
    setFailure(null);
    setPending(true);
    const error = await signCharter(parsed.data);
    setPending(false);
    if (error) return setFailure(error);
    onSigned();
  }

  return (
    <Screen
      header={<SignupHelpBar />}
      scroll={{ ref: scroller, onMetrics }}
      footer={
        screen === SIGNATURE ? (
          <>
            {missing ? <Notice tone="error">{missing}</Notice> : null}
            {failure ? <Notice tone="error">{failure}</Notice> : null}
            <FicheButton label={t.submit} tall onPress={() => void submit()} loading={pending} />
          </>
        ) : (
          <>
            {!reading && nextName ? (
              <Text style={styles.footerNote}>{t.nextPart(nextName)}</Text>
            ) : null}
            <FicheButton
              label={
                reading
                  ? t.readMore
                  : screen === ENGAGEMENT
                    ? ENGAGEMENT_TEXT.agreeTitle
                    : section && (!sectionAccepted || ticking)
                      ? t.acceptRules(section.rules.length)
                      : t.continueReading
              }
              variant={reading ? "secondary" : "primary"}
              icon={reading ? ArrowDown : undefined}
              tall
              onPress={advance}
            />
          </>
        )
      }
    >
      <StepsBar
        label={t.part(screen + 1, SCREENS, SCREEN_NAMES[screen] ?? "")}
        step={screen + 1}
        total={SCREENS}
        text={t.partTag}
        onBack={screen > 0 ? () => go(screen - 1) : undefined}
        home={signup && screen > 0}
      />

      {screen === 0 ? (
        <>
          {signup ? null : <Notice tone="info">{t.intro}</Notice>}
          <CharterHero howTo={t.howToParts} />
          {signup ? <HelpVideoCard id="v04-charte" /> : null}
          <PrincipleCard />
        </>
      ) : null}

      {section ? (
        <Pile key={screen} left={SCREENS - 1 - screen}>
          <Leaving leaving={ticking}>
            <SectionSheet
              section={section}
              index={screen}
              accepted={sectionAccepted}
              ticking={ticking}
              tag={t.accepted}
            />
          </Leaving>
        </Pile>
      ) : null}

      {screen === PROMISES ? (
        <>
          <Pile left={SCREENS - 1 - screen}>
            <PromisesSheet index={PARTS + 1} />
          </Pile>
          <CheerSection />
        </>
      ) : null}

      {screen === ENGAGEMENT ? (
        <Pile left={SCREENS - 1 - screen}>
          <EngagementSheet />
        </Pile>
      ) : null}

      {screen === SIGNATURE ? (
        <MarginSheet icon={Hand} title={T.signatureTitle} why={T.signatureWhy}>
          {editing ? (
            <View style={styles.fields}>
              <ToolField label={t.name} value={name} onChangeText={setName} autoComplete="name" />
              <ToolField label={t.company} value={company} onChangeText={setCompany} />
              <ToolField
                label={t.siret}
                value={siret}
                onChangeText={setSiret}
                keyboardType="number-pad"
              />
            </View>
          ) : (
            <View>
              <DashRule />
              <View style={styles.signer}>
                <View accessible aria-label={t.signer} style={styles.grow}>
                  <Text style={styles.strong}>{name}</Text>
                  <Text style={styles.small}>
                    {`${company} · ${t.recap.siret} ${normalizeSiret(siret)}`}
                  </Text>
                </View>
                <Pressable role="button" onPress={() => setEditing(true)} hitSlop={12}>
                  <Text style={styles.link}>{t.edit}</Text>
                </Pressable>
              </View>
              <DashRule />
            </View>
          )}
          <Text style={styles.label}>{t.signature}</Text>
          <SignaturePad onChange={setSignature} />
          <AgreeRow checked={agree} onChange={setAgree} />
        </MarginSheet>
      ) : null}
    </Screen>
  );
}

/** Règles cochées, la feuille glisse de la pile. */
function Leaving({ leaving, children }: { leaving: boolean; children: ReactNode }) {
  const gone = useSharedValue(0);
  useEffect(() => {
    if (leaving) gone.set(withDelay(TICKING_MS - 260, withTiming(1, { duration: 260 })));
  }, [leaving, gone]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - gone.get(),
    transform: [{ translateX: `${gone.get() * -9}%` }, { rotate: `${gone.get() * -1.6}deg` }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Acceptation de la charte : une case qu'on coche au crayon. */
function AgreeRow({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Pressable
      role="checkbox"
      aria-checked={checked}
      aria-label={T.agreeTitle}
      onPress={() => {
        haptic.select();
        onChange(!checked);
      }}
      style={({ pressed }) => [styles.agree, pressed && styles.pressed]}
    >
      <View style={styles.box}>
        {checked ? (
          <View style={styles.tick}>
            <PencilCheck delay={0} />
          </View>
        ) : null}
      </View>
      <View style={styles.grow}>
        <Text style={styles.strong}>{T.agreeTitle}</Text>
        <Text style={styles.small}>{T.agreeText}</Text>
      </View>
    </Pressable>
  );
}

/** Charte signée : le récapitulatif, ou la relecture. */
function CharterSigned({ acceptance }: { acceptance: CharterAcceptanceRow }) {
  const [reread, setReread] = useState(false);
  if (reread) return <CharterText onClose={() => setReread(false)} />;
  return <CharterDone acceptance={acceptance} onReread={() => setReread(true)} />;
}

/** La charte entière, déjà acceptée, à relire. */
function CharterText({ onClose }: { onClose: () => void }) {
  return (
    <Screen
      header={<SignupHelpBar />}
      footer={<FicheButton label={fr.nav.back} variant="secondary" tall onPress={onClose} />}
    >
      {CHARTER_SECTIONS.map((section, i) => (
        <SectionSheet
          key={section.id}
          section={section}
          index={i}
          accepted
          ticking={false}
          tag={t.accepted}
        />
      ))}
      <PromisesSheet index={PARTS + 1} />
      <EngagementSheet />
    </Screen>
  );
}

/** Écran de bienvenue après la signature, avec le récapitulatif, comme sur le site. */
function CharterDone({
  acceptance,
  onReread,
}: {
  acceptance: CharterAcceptanceRow;
  onReread: () => void;
}) {
  // Pendant l'inscription, la suite du parcours guidé (ADR 0374) : le premier document.
  const [dossier] = useFocusData(loadDossier);
  const draft = dossier?.status === "brouillon" || dossier?.status === "refuse";
  // Inscription en cours, comme le parcours guidé : l'écran enchaîne vers « Mon dossier ».
  const signup = draft || dossier?.status === "en_verification" || !dossier;
  const signedAt = new Date(acceptance.accepted_at);
  const date = signedAt.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: PARIS,
  });
  const time = signedAt.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: PARIS,
  });
  const recap: [string, string][] = [
    [t.recap.company, acceptance.company],
    [t.recap.siret, acceptance.siret],
    [t.recap.signedAt, t.signedOn(date, time)],
    [
      t.recap.rules,
      t.recap.rulesValue(
        CHARTER_RULE_COUNT,
        CHARTER_RULES[0]?.code ?? "",
        CHARTER_RULES.at(-1)?.code ?? "",
      ),
    ],
    [t.recap.engagement, t.recap.engagementValue(ENGAGEMENT_VERSION)],
    [t.recap.level, T.startLevel],
  ];
  return (
    <Screen header={<SignupHelpBar />}>
      <StepsBar label={T.doneEyebrow} step={1} total={1} text={t.partTag} home={signup} />
      <DeskSheet style={styles.done}>
        <Seal />
        <Text style={styles.eyebrow}>{T.doneEyebrow}</Text>
        <Text role="heading" aria-level={1} style={styles.doneTitle}>
          {T.doneTitle(acceptance.signer_name.split(" ")[0] ?? null)}
        </Text>
        <Text style={styles.doneLead}>{T.doneLead}</Text>
        <View style={styles.recap}>
          {recap.map(([label, value]) => (
            <View key={label}>
              <DashRule />
              <View style={styles.recapRow}>
                <Text style={styles.small}>{label}</Text>
                <Text style={styles.recapValue}>{value}</Text>
              </View>
            </View>
          ))}
        </View>
        <View style={styles.doneActions}>
          <FicheButton
            label={draft ? t.continueDossier : t.continue}
            tall
            onPress={() =>
              void openNextStep("charte").then((opened) => {
                if (opened) return;
                // Artisan validé (lot 5, F-332) : retour à l'écran d'où il vient (Mon entreprise).
                if (!signup && router.canGoBack()) router.back();
                else router.replace("/pro");
              })
            }
          />
          <Pressable role="button" onPress={onReread} hitSlop={10} style={styles.reread}>
            <Text style={styles.link}>{t.reread}</Text>
          </Pressable>
        </View>
      </DeskSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  strong: { fontFamily: font.bold, fontSize: 16, lineHeight: 22, color: INK.strong },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: INK.muted },
  label: { fontFamily: font.semibold, fontSize: 14, color: INK.strong },
  link: { fontFamily: font.bold, fontSize: 14, color: colors["primary-strong"] },
  footerNote: { fontFamily: font.regular, fontSize: 13, textAlign: "center", color: INK.muted },
  fields: { gap: spacing(3) },
  signer: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3),
  },
  agree: { flexDirection: "row", alignItems: "flex-start", gap: 14, paddingVertical: spacing(2) },
  box: {
    width: 26,
    height: 26,
    marginTop: 1,
    borderWidth: 1.5,
    borderColor: "#8b826b",
    borderRadius: 4,
    backgroundColor: "rgba(255, 255, 255, 0.6)",
    transform: [{ rotate: "-2.5deg" }],
  },
  tick: { position: "absolute", right: -9.5, bottom: 1.5 },
  done: {
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(7),
    paddingHorizontal: 20,
  },
  eyebrow: {
    marginTop: spacing(2),
    fontFamily: font.bold,
    fontSize: 12,
    letterSpacing: 0.72,
    textAlign: "center",
    textTransform: "uppercase",
    color: colors["primary-strong"],
  },
  doneTitle: {
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 37,
    letterSpacing: -0.9,
    textAlign: "center",
    color: INK.strong,
  },
  doneLead: {
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
    color: INK.muted,
  },
  recap: { alignSelf: "stretch", marginTop: spacing(2) },
  recapRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 10,
  },
  recapValue: {
    flex: 1,
    fontFamily: font.bold,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "right",
    color: INK.strong,
  },
  doneActions: { alignSelf: "stretch", gap: spacing(3) },
  reread: { alignSelf: "center", paddingVertical: 6 },
});
