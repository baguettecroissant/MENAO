import {
  SECRETARY_GREETING_MAX,
  SECRETARY_SPOKEN_NAME_MAX,
  SECRETARY_VOICES,
  callOutcome,
  callReason,
  defaultSecretaryGreeting,
  isSecretaryTodoOutcome,
  secretaryGreeting,
  secretaryLineState,
  secretaryVoice,
  secretaryWords,
  type SecretaryVoice,
  type SecretaryVoiceKey,
} from "@menao/core";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronRight,
  Pause,
  Phone,
  Play,
  RotateCcw,
  Settings as SettingsIcon,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { PageHead } from "@/components/pro/dossier-kit";
import {
  FicheButton,
  FicheCard,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
} from "@/components/pro/fiche-kit";
import { SecretaryTestCall } from "@/components/pro/secretary-test-call";
import { ProgressBar, SwitchCard, ToolField } from "@/components/pro/tools-kit";
import { Swipe } from "@/components/list-kit";
import { Segmented } from "@/components/segmented";
import { withTeamPermission } from "@/components/team-gate";
import { ExampleLock } from "@/components/examples";
import { fr } from "@/i18n/fr";
import { env } from "@/lib/env";
import { useExamplesActive } from "@/lib/examples";
import { formatDayLabel, formatTime } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { OUTCOME_TONES } from "@/lib/secretary-calls";
import {
  loadSecretary,
  markSecretaryCall,
  saveSecretarySettings,
  setSecretaryPaused,
  type Secretary,
  type SecretaryCall,
  type SecretarySettings,
} from "@/lib/secretary";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proSecretary;
const tc = fr.proSecretaryCalls;
const { colors, font, spacing } = theme;
const VISITS = [30, 60, 90, 120] as const;
/** Extraits des voix, servis par le site (F-273). */
const SITE = new URL(env.siteUrl).origin;
type View_ = "todo" | "all" | "settings";
/** Appels montrés à la fois ; « Voir plus d'appels » en montre 20 de plus (V2, F-280). */
const PAGE_SIZE = 20;
type Included = Extract<Secretary, { included: true }>;

/** « 0612345678 » ou « +33612345678 » → « 06 12 34 56 78 » ; un autre format est laissé tel quel. */
function phone(value: string): string {
  const digits = value.replace(/^\+33/, "0").replace(/\D/g, "");
  return digits.length === 10 ? digits.replace(/(\d{2})(?=\d)/g, "$1 ") : value;
}

/**
 * Rubrique « Secrétaire » dans l'application (lot 68, ADR 0362, maquette « SecretaireApp »), comme
 * sur le site (ADR 0244) : les appels à traiter (appeler, voir dans l'agenda, marquer traité),
 * l'historique, puis les réglages et l'essai. Patron et chef d'équipe. Aucun achat : ni
 * « Recharger », ni lien vers les formules (règle 10).
 */
function SecretaryScreen() {
  const [secretary, reload] = useFocusData(loadSecretary);
  const [view, setView] = useState<View_>("todo");
  const [shown, setShown] = useState(PAGE_SIZE);
  const examples = useExamplesActive();

  if (secretary === undefined) return <FicheSkeleton />;
  if (secretary === null) {
    return (
      <FicheScreen onRefresh={reload}>
        <PageHead title={t.title} />
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  if (!secretary.included) {
    return (
      <FicheScreen onRefresh={reload}>
        <PageHead title={t.title} />
        <FicheCard padding={4.5} gap={2.5}>
          <Text style={styles.cardTitle}>{t.notIncluded.title}</Text>
          <Text style={styles.text}>{t.notIncluded.text}</Text>
          <Text style={styles.soft}>{t.notIncluded.note}</Text>
        </FicheCard>
      </FicheScreen>
    );
  }
  if (view === "settings") {
    return <Settings secretary={secretary} onBack={() => setView("todo")} onSaved={reload} />;
  }

  // V2 (F-280, maquette « V2 simplifiée — téléphone ») : la secrétaire et la roue des réglages,
  // l'interrupteur, trois chiffres, ce qu'elle fait en pastilles, puis les appels par jour, 20 à
  // la fois ; glisser un appel vers la gauche le marque traité.
  const rows = view === "all" ? secretary.all : secretary.todo;
  const visible = rows.slice(0, shown);
  const swipeable = !examples && rows.some((call) => markable(call));
  return (
    <FicheScreen onRefresh={reload}>
      <Head secretary={secretary} onSettings={() => setView("settings")} />
      <PauseSwitch secretary={secretary} onChanged={reload} />
      <LineBanner secretary={secretary} />
      <Figures secretary={secretary} />
      <DutyChips secretary={secretary} onSettings={() => setView("settings")} />
      <Segmented<"todo" | "all">
        label={t.tabsLabel}
        options={[
          { value: "todo", label: tc.tabsShort.todo(secretary.todo.length) },
          { value: "all", label: tc.tabsShort.all },
        ]}
        value={view}
        onChange={(next) => {
          setView(next);
          setShown(PAGE_SIZE);
        }}
      />
      {rows.length === 0 ? (
        <Text style={styles.text}>{view === "all" ? tc.allEmpty : tc.todoEmpty}</Text>
      ) : (
        groupByDay(visible).map((group) => (
          <View key={group.day} style={styles.group}>
            <Text style={styles.groupTitle}>{group.day}</Text>
            <View style={styles.groupCard}>
              {group.items.map((call, i) => (
                <CallRow
                  key={call.id}
                  call={call}
                  last={i === group.items.length - 1}
                  onChanged={reload}
                />
              ))}
            </View>
          </View>
        ))
      )}
      {rows.length > visible.length ? (
        <FicheButton
          label={tc.more}
          variant="secondary"
          onPress={() => setShown((n) => n + PAGE_SIZE)}
        />
      ) : null}
      {swipeable ? <Text style={styles.hint}>{tc.swipeHint}</Text> : null}
    </FicheScreen>
  );
}

/** Appels regroupés par jour (« Aujourd'hui », « Hier », puis la date), du plus récent. */
function groupByDay(calls: SecretaryCall[]): { day: string; items: SecretaryCall[] }[] {
  const groups: { day: string; items: SecretaryCall[] }[] = [];
  for (const call of calls) {
    const day = formatDayLabel(call.started_at);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(call);
    else groups.push({ day, items: [call] });
  }
  return groups;
}

/** Un appel se marque traité (ou se remet à traiter) s'il demande une suite. */
function markable(call: SecretaryCall): boolean {
  return isSecretaryTodoOutcome(callOutcome(call)) || call.done_at !== null;
}

const tl = t.line;
const verifiedDay = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});

/** En-tête (V2, F-280) : l'avatar et sa pastille, le prénom, l'état en une ligne, la roue. */
function Head({ secretary, onSettings }: { secretary: Included; onSettings: () => void }) {
  const { line } = secretary;
  const voice = secretaryVoice(secretary.settings.voice);
  const state = line ? secretaryLineState(line) : "non_branchee";
  const paused = line?.paused ?? false;
  const status = paused
    ? tc.statusShortPaused
    : state === "verifiee"
      ? line?.mode === "toujours"
        ? tc.statusShortAll
        : tc.statusShortOn
      : state === "attente"
        ? tc.statusShortWaiting
        : tc.statusShortOff;
  return (
    <View style={styles.head}>
      <View>
        <VoiceAvatar voice={voice} size={48} />
        <View
          style={[
            styles.lineDot,
            {
              backgroundColor:
                paused || secretary.gauge.level === "epuise" ? colors.danger : "#22c55e",
            },
          ]}
        />
      </View>
      <View style={styles.callText}>
        <Text role="heading" aria-level={1} style={styles.headTitle}>
          {voice.name}
        </Text>
        <Text style={styles.soft} numberOfLines={1}>
          {status}
        </Text>
      </View>
      <Pressable
        role="button"
        aria-label={tc.settingsLabel}
        onPress={() => {
          haptic.select();
          onSettings();
        }}
        hitSlop={6}
        style={({ pressed }) => [styles.gear, pressed && styles.pressed]}
      >
        <SettingsIcon size={20} color={colors.foreground} />
      </Pressable>
    </View>
  );
}

/** Interrupteur « en service » / « en pause » (F-275, ADR 0471 ; V2, F-280). */
function PauseSwitch({
  secretary,
  onChanged,
}: {
  secretary: Included;
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const examples = useExamplesActive();
  const { line } = secretary;
  if (!line || examples) return null;
  const paused = line.paused;
  const name = secretaryVoice(secretary.settings.voice).name;

  async function toggle() {
    haptic.select();
    setBusy(true);
    const ok = await setSecretaryPaused(!paused);
    await onChanged();
    setBusy(false);
    if (!ok) toast.info(fr.errors.generic);
  }

  return (
    <Pressable
      role="switch"
      aria-checked={!paused}
      disabled={busy}
      onPress={() => void toggle()}
      style={({ pressed }) => [styles.switchRow, (pressed || busy) && styles.pressed]}
    >
      <Text style={styles.switchText}>{paused ? tc.switchOff(name) : tc.switchOn(name)}</Text>
      <View style={[styles.switchTrack, paused ? styles.switchTrackOff : styles.switchTrackOn]}>
        <View style={styles.switchKnob} />
      </View>
    </Pressable>
  );
}

/** Bandeau jaune seulement quand la ligne demande une action : vérifier ou brancher. */
function LineBanner({ secretary }: { secretary: Included }) {
  const examples = useExamplesActive();
  const { line } = secretary;
  if (!line || examples || line.paused) return null;
  const state = secretaryLineState(line);
  if (state === "verifiee") return null;
  const waiting = state === "attente";
  return (
    <Pressable
      role="link"
      onPress={() =>
        router.push({
          pathname: "/pro-secretaire-brancher",
          params: waiting ? { verifier: "1" } : {},
        })
      }
      style={({ pressed }) => [styles.banner, pressed && styles.pressed]}
    >
      <AlertCircle size={16} color={colors.warning} />
      <Text style={styles.bannerText}>
        <Text style={styles.bannerStrong}>{waiting ? tc.bannerWaiting : tc.bannerOff}</Text>
        {` · ${waiting ? tc.bannerWaitingAction : tc.bannerOffAction}`}
      </Text>
      <ChevronRight size={16} color={colors.warning} />
    </Pressable>
  );
}

/**
 * Carte sombre « Votre ligne » (F-275, ADR 0471), dans les réglages depuis la V2 : la ligne
 * renvoyée, son état, le mode, puis les liens vers « Brancher ma ligne ».
 */
function LineCard({ secretary }: { secretary: Included }) {
  const examples = useExamplesActive();
  const { line } = secretary;
  const words = secretaryWords(secretary.settings.voice);
  const state = line ? secretaryLineState(line) : "non_branchee";
  const open = (params: Record<string, string> = {}) =>
    router.push({ pathname: "/pro-secretaire-brancher", params });
  return (
    <View style={styles.lineCard}>
      <Text style={styles.lineCardTitle}>{tl.cardTitle}</Text>
      {line?.line && state !== "non_branchee" ? (
        <>
          <Text style={styles.lineNumber}>{phone(line.line)}</Text>
          <View style={styles.lineRow}>
            {state === "verifiee" && line.verifiedAt ? (
              <Check size={16} strokeWidth={3} color="#22c55e" />
            ) : (
              <View style={styles.lineWaitingDot} />
            )}
            <Text style={styles.lineSoft}>
              {state === "verifiee" && line.verifiedAt
                ? tl.verifiedOn(verifiedDay.format(new Date(line.verifiedAt)))
                : tl.waiting}
            </Text>
          </View>
          {line.mode ? (
            <Text style={styles.lineSoft}>{tl.modeText(line.mode, words.Il)}</Text>
          ) : null}
          {!examples ? (
            <View style={styles.lineLinks}>
              {state === "attente" ? (
                <Tappable onPress={() => open({ verifier: "1" })} role="link">
                  <Text style={styles.lineLink}>{tl.verify}</Text>
                </Tappable>
              ) : null}
              <Tappable onPress={() => open()} role="link">
                <Text style={styles.lineLink}>{tl.change}</Text>
              </Tappable>
              <Tappable onPress={() => open({ debrancher: "1" })} role="link">
                <Text style={styles.lineLink}>{tl.disconnect}</Text>
              </Tappable>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <Text style={styles.lineNumber}>{tl.notConnected}</Text>
          <Text style={styles.lineSoft}>{tl.offText(words.Il)}</Text>
          {line && !examples ? (
            <FicheButton label={tl.connect} icon={Phone} onPress={() => open()} />
          ) : null}
        </>
      )}
    </View>
  );
}

/** Chiffres de la semaine (F-276 ; V2, F-280) : appels pris, rendez-vous posés, minutes. */
function Figures({ secretary }: { secretary: Included }) {
  const { week, gauge } = secretary;
  const total = gauge.includedMinutes + gauge.topUpMinutes;
  const cell = (value: number, label: string, danger = false) => (
    <View style={styles.figure}>
      <Text style={[styles.figureValue, danger && styles.danger]}>{value}</Text>
      <Text style={styles.figureLabel}>{label}</Text>
    </View>
  );
  return (
    <View style={styles.figures} role="group" aria-label={tc.weekLabel}>
      {cell(week.appels, tc.figuresShort.calls(week.appels))}
      {cell(week.rendez_vous, tc.figuresShort.appointments)}
      {cell(gauge.usedMinutes, tc.figuresShort.minutes(total), gauge.level === "epuise")}
    </View>
  );
}

/**
 * Un appel en ligne compacte (V2, F-280) : pastille, nom, étiquette, heure, le résumé sur une
 * ligne et le bouton « Rappeler ». Un toucher ouvre la fiche ; glisser vers la gauche le marque
 * traité (ou le remet à traiter).
 */
function CallRow({
  call,
  last,
  onChanged,
}: {
  call: SecretaryCall;
  last: boolean;
  onChanged: () => Promise<void>;
}) {
  const examples = useExamplesActive();
  const outcome = callOutcome(call);
  const done = call.done_at !== null;
  const reason = callReason(call);
  const name = call.caller_name ?? tc.anonymous;
  const tone = OUTCOME_TONES[outcome];

  async function toggle() {
    const ok = await markSecretaryCall(call.id, !done);
    await onChanged();
    if (!ok) toast.info(fr.errors.generic);
  }

  return (
    <Swipe
      enabled={!examples && markable(call)}
      actions={[
        {
          label: done ? tc.markTodo : tc.markDone,
          icon: done ? RotateCcw : Check,
          tone: done ? "primary" : "success",
          onPress: () => void toggle(),
        },
      ]}
    >
      <View style={[styles.row, !last && styles.rowBorder, done && styles.callDone]}>
        <Tappable
          onPress={() =>
            router.push({ pathname: "/pro-secretaire-appel", params: { id: call.id } })
          }
          role="link"
          aria-label={tc.open(name)}
          style={styles.rowMain}
        >
          <View style={[styles.rowDot, { backgroundColor: DOT_COLORS[tone] }]} />
          <View style={styles.callText}>
            <View style={styles.rowTop}>
              <Text style={styles.rowName} numberOfLines={1}>
                {name}
              </Text>
              <FicheTag text={tc.tags[outcome] ?? ""} tone={tone} />
              <Text style={[styles.meta, styles.callWhen]}>{formatTime(call.started_at)}</Text>
            </View>
            <Text style={styles.rowSummary} numberOfLines={1}>
              {call.summary ?? (reason ? `« ${reason} »` : tc.noSummary)}
            </Text>
          </View>
        </Tappable>
        {call.caller_phone && !examples ? (
          <Pressable
            role="button"
            aria-label={`${tc.callBack} ${name}`}
            onPress={() => {
              haptic.tap();
              void Linking.openURL(`tel:${call.caller_phone}`);
            }}
            hitSlop={4}
            style={({ pressed }) => [styles.rowCall, pressed && styles.pressed]}
          >
            <Phone size={16} color={colors["primary-strong"]} />
          </Pressable>
        ) : null}
      </View>
    </Swipe>
  );
}

const DOT_COLORS: Record<string, string> = {
  danger: colors.danger,
  primary: colors.primary,
  warning: colors.warning,
  neutral: colors["border-strong"],
  success: colors.success,
};

/** Réglages et essai : la carte de la secrétaire, puis ce qu'elle annonce et ce qu'elle peut faire. */
function Settings({
  secretary,
  onBack,
  onSaved,
}: {
  secretary: Included;
  onBack: () => void;
  onSaved: () => Promise<void>;
}) {
  const [values, setValues] = useState<SecretarySettings>(secretary.settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);
  const examples = useExamplesActive();
  const { gauge } = secretary;
  const total = gauge.includedMinutes + gauge.topUpMinutes;
  const exhausted = gauge.level === "epuise";
  // Phrases accordées à la voix choisie (F-273) : « Elle »/« Il », « la »/« le ».
  const words = secretaryWords(values.voice);
  // Lot 4 (F-277) : phrase par défaut tant qu'aucune autre n'est écrite (elle suit nom et voix).
  const company = values.displayName.trim() || secretary.company;
  const voiceName = secretaryVoice(values.voice).name;
  const greeting = values.greeting ?? defaultSecretaryGreeting(company, voiceName);
  const set = (patch: Partial<SecretarySettings>) => setValues((v) => ({ ...v, ...patch }));

  async function save() {
    setSaving(true);
    setError(null);
    const failure = await saveSecretarySettings(values, secretary.company);
    setSaving(false);
    if (failure) return setError(failure);
    toast.success(t.settings.saved);
    await onSaved();
  }

  return (
    <FicheScreen
      keyboard
      onRefresh={onSaved}
      footer={
        <ExampleLock locked={examples} note>
          <FicheButton label={t.settings.save} tall onPress={() => void save()} loading={saving} />
        </ExampleLock>
      }
    >
      <Pressable
        role="link"
        onPress={onBack}
        hitSlop={6}
        style={({ pressed }) => [styles.back, pressed && styles.pressed]}
      >
        <ArrowLeft size={18} color={colors["primary-strong"]} />
        <Text style={styles.reset}>{tc.backToCalls}</Text>
      </Pressable>
      <PageHead title={tc.settingsLabel} />
      {/* V2 (F-280) : la ligne et ce qu'elle fait passent dans les réglages. */}
      <LineCard secretary={secretary} />
      <Duties secretary={secretary} />
      <FicheCard padding={4} gap={3}>
        <View style={styles.identity}>
          {/* F-273 : l'avatar de la voix choisie remplace l'initiale. */}
          <VoiceAvatar voice={secretaryVoice(values.voice)} size={46} />
          <View style={styles.callText}>
            <Text style={styles.callName}>{secretary.name}</Text>
            <Text style={[styles.state, exhausted ? styles.danger : styles.success]}>
              {exhausted ? t.paused : t.answering}
            </Text>
          </View>
        </View>
        {total > 0 ? (
          <View style={styles.gauge}>
            <View style={styles.gaugeHead}>
              <Text style={styles.gaugeLabel}>{t.minutesLabel}</Text>
              <Text style={styles.meta}>{t.minutesOf(gauge.remainingMinutes, total)}</Text>
            </View>
            <ProgressBar
              value={gauge.remainingMinutes}
              target={total}
              label={t.minutesLabel}
              color={
                gauge.level === "ok"
                  ? colors.primary
                  : gauge.level === "alerte"
                    ? colors.warning
                    : colors.danger
              }
            />
          </View>
        ) : null}
        {calling ? (
          <SecretaryTestCall
            onClose={() => {
              setCalling(false);
              void onSaved();
            }}
          />
        ) : (
          <>
            <FicheButton
              label={t.test.start}
              icon={Play}
              variant="dark"
              disabled={exhausted || examples}
              onPress={() => setCalling(true)}
            />
            <Text style={styles.soft}>{exhausted ? t.test.noMinutes : t.test.hint(words.le)}</Text>
          </>
        )}
      </FicheCard>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <ToolField
        label={t.settings.displayName}
        value={values.displayName}
        onChangeText={(displayName) => setValues((v) => ({ ...v, displayName }))}
        maxLength={80}
        hint={t.settings.displayNameHint(secretary.company)}
      />
      <ToolField
        label={t.settings.spokenName}
        value={values.spokenName}
        onChangeText={(spokenName) => setValues((v) => ({ ...v, spokenName }))}
        maxLength={SECRETARY_SPOKEN_NAME_MAX}
        hint={t.settings.spokenNameHint}
      />
      <VoicePicker
        value={values.voice}
        onChange={(voice) => set({ voice })}
        preview={secretaryGreeting(values.greeting, company, voiceName)}
      />
      {/* Lot 4 (F-277, ADR 0473, maquette « Réglages ») : première phrase, cinq interrupteurs. */}
      <View style={styles.block}>
        <Text style={[styles.label, styles.legend]}>{t.settings.greetingTitle}</Text>
        <ToolField
          label={t.settings.greetingLabel}
          value={greeting}
          onChangeText={(text) => set({ greeting: text })}
          multiline
          numberOfLines={3}
          maxLength={SECRETARY_GREETING_MAX}
        />
        {values.greeting !== null ? (
          <Pressable
            role="button"
            onPress={() => set({ greeting: null })}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={styles.reset}>{t.settings.greetingReset}</Text>
          </Pressable>
        ) : null}
      </View>
      <SwitchCard
        label={t.settings.toggles.rdv?.title ?? ""}
        hint={t.settings.toggles.rdv?.text}
        value={values.canBook}
        onChange={(canBook) => set({ canBook })}
      >
        {values.canBook ? (
          <View style={styles.block}>
            <Text style={styles.label}>{t.settings.visit}</Text>
            <Segmented
              label={t.settings.visit}
              options={VISITS.map((value) => ({
                value,
                label: t.settings.visitChoices[value] ?? String(value),
              }))}
              value={values.visitMinutes}
              onChange={(visitMinutes) => set({ visitMinutes })}
            />
          </View>
        ) : null}
      </SwitchCard>
      <SwitchCard
        label={t.settings.toggles.urgence?.title ?? ""}
        hint={t.settings.toggles.urgence?.text}
        value={values.transferUrgent}
        onChange={(transferUrgent) => set({ transferUrgent })}
      >
        {values.transferUrgent ? (
          <ToolField
            label={t.settings.urgentPhone}
            value={values.urgentPhone}
            onChangeText={(urgentPhone) => set({ urgentPhone })}
            keyboardType="phone-pad"
            autoComplete="tel"
            hint={t.settings.urgentPhoneHint(
              secretary.line?.line ? phone(secretary.line.line) : null,
            )}
          />
        ) : null}
      </SwitchCard>
      <SwitchCard
        label={t.settings.toggles.sms?.title ?? ""}
        hint={t.settings.toggles.sms?.text}
        value={values.smsCaller}
        onChange={(smsCaller) => set({ smsCaller })}
      />
      <SwitchCard
        label={t.settings.toggles.demarchage?.title ?? ""}
        hint={t.settings.toggles.demarchage?.text}
        value={values.screenSpam}
        onChange={(screenSpam) => set({ screenSpam })}
      />
      <SwitchCard
        label={t.settings.toggles.horaires?.title ?? ""}
        hint={t.settings.toggles.horaires?.text}
        value={values.announceClosed}
        onChange={(announceClosed) => set({ announceClosed })}
      />
      <Text style={[styles.label, styles.legend]}>{t.settings.knowTitle(words.il)}</Text>
      <ToolField
        label={t.settings.instructions}
        value={values.instructions}
        onChangeText={(instructions) => setValues((v) => ({ ...v, instructions }))}
        multiline
        numberOfLines={3}
        maxLength={600}
        hint={`${t.settings.knowText} ${t.settings.instructionsHint}`}
      />
      <Tappable
        role="link"
        aria-label={`${t.settings.hours}. ${secretary.hours ? t.settings.hoursSet(words.Il) : t.settings.hoursMissing(words.il)}`}
        onPress={() => router.push("/pro-disponibilites")}
        style={styles.hours}
      >
        <View style={[styles.callIcon, styles.iconPrimary]}>
          <CalendarClock size={19} color={colors["primary-strong"]} />
        </View>
        <View style={styles.callText}>
          <Text style={styles.hoursTitle}>{t.settings.hours}</Text>
          <Text style={[styles.meta, !secretary.hours && styles.warning]}>
            {secretary.hours ? t.settings.hoursSet(words.Il) : t.settings.hoursMissing(words.il)}
          </Text>
        </View>
        <ChevronRight size={20} color={colors["muted-foreground"]} />
      </Tappable>
    </FicheScreen>
  );
}

/**
 * Choix de la voix (F-273, maquette du 10/12/2026) : quatre voix en cartes, un extrait à écouter
 * pour chacune (lu depuis le site), puis ses premiers mots au téléphone, accordés à la voix.
 */
function VoicePicker({
  value,
  onChange,
  preview,
}: {
  value: SecretaryVoiceKey;
  onChange: (key: SecretaryVoiceKey) => void;
  /** Première phrase entendue (F-277), déjà accordée au nom et à la voix. */
  preview: string;
}) {
  const tv = t.settings.voice;
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [playing, setPlaying] = useState<SecretaryVoiceKey | null>(null);

  // Fin de l'extrait : le bouton revient à « Écouter ».
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- suit l'état du lecteur
    if (status.didJustFinish) setPlaying(null);
  }, [status.didJustFinish]);

  async function toggle(voice: SecretaryVoice) {
    haptic.select();
    player.pause();
    if (playing === voice.key) {
      setPlaying(null);
      return;
    }
    setPlaying(voice.key);
    try {
      await setAudioModeAsync({ playsInSilentMode: true });
      player.replace({ uri: `${SITE}${voice.sample}` });
      player.play();
    } catch {
      setPlaying(null);
    }
  }

  return (
    <View style={styles.block} role="radiogroup" aria-label={tv.legend}>
      <Text style={[styles.label, styles.legend]}>{tv.legend}</Text>
      {SECRETARY_VOICES.map((voice) => {
        const selected = voice.key === value;
        const isPlaying = playing === voice.key;
        const PlayIcon = isPlaying ? Pause : Play;
        return (
          <View key={voice.key} style={[styles.voice, selected && styles.voiceSelected]}>
            <Pressable
              role="radio"
              aria-checked={selected}
              aria-label={`${voice.name}, ${tv.kind[voice.gender]} · ${voice.tone}`}
              onPress={() => {
                haptic.select();
                onChange(voice.key);
              }}
              style={styles.voiceChoice}
            >
              <View style={[styles.radio, selected && styles.radioOn]}>
                {selected ? <View style={styles.radioDot} /> : null}
              </View>
              <VoiceAvatar voice={voice} size={48} />
              <View style={styles.callText}>
                <Text style={styles.voiceName}>{voice.name}</Text>
                <Text style={styles.voiceKind}>
                  {tv.kind[voice.gender]} · {voice.tone}
                </Text>
              </View>
            </Pressable>
            <Pressable
              role="button"
              aria-label={isPlaying ? tv.pauseLabel(voice.name) : tv.playLabel(voice.name)}
              onPress={() => void toggle(voice)}
              style={({ pressed }) => [styles.listen, pressed && styles.pressed]}
            >
              <PlayIcon size={13} color={colors.foreground} fill={colors.foreground} />
              <Text style={styles.listenText}>{isPlaying ? tv.pause : tv.play}</Text>
            </Pressable>
          </View>
        );
      })}
      <View style={styles.greeting}>
        <VoiceAvatar voice={secretaryVoice(value)} size={40} />
        <View style={styles.callText}>
          <Text style={styles.greetingTitle}>{tv.greetingTitle}</Text>
          <Text style={styles.greetingText}>« {preview} »</Text>
        </View>
      </View>
    </View>
  );
}

/** Pastilles de la maquette « Main » (F-277) ; gris quand la règle est coupée. */
const DUTY_COLORS = {
  rdv: "#4869f6",
  urgence: "#ef4444",
  sms: "#22c55e",
  demarchage: "#f59e0b",
  horaires: "#8b93a1",
} as const;

/** Les cinq règles de la secrétaire d'après ses réglages réels (F-277, ADR 0473). */
function dutyRules(secretary: Included) {
  const d = t.duties;
  const s = secretary.settings;
  const words = secretaryWords(s.voice);
  const visit = t.settings.visitChoices[s.visitMinutes] ?? "";
  return [
    { key: "rdv", on: s.canBook, ...(s.canBook ? d.rdv(visit) : d.rdvOff) },
    {
      key: "urgence",
      on: s.transferUrgent,
      ...(s.transferUrgent ? d.urgence(words.il) : d.urgenceOff(words.Il)),
    },
    { key: "sms", on: s.smsCaller, ...(s.smsCaller ? d.sms : d.smsOff) },
    {
      key: "demarchage",
      on: s.screenSpam,
      ...(s.screenSpam ? d.demarchage(secretary.week.demarchages) : d.demarchageOff),
    },
    {
      key: "horaires",
      on: s.announceClosed,
      ...(s.announceClosed ? d.horaires(words.il) : d.horairesOff(words.Il)),
    },
  ] as const;
}

/**
 * « Ce qu'elle fait pour vous » en pastilles (V2, F-280), sur la page des appels : une pastille
 * par règle (grise si coupée), et « Modifier » vers les réglages.
 */
function DutyChips({ secretary, onSettings }: { secretary: Included; onSettings: () => void }) {
  const words = secretaryWords(secretary.settings.voice);
  return (
    <View style={styles.chipsCard}>
      <View style={styles.chipsHead}>
        <Text style={styles.chipsTitle}>{t.duties.title(words.il)}</Text>
        <Pressable
          role="link"
          onPress={onSettings}
          hitSlop={8}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.chipsEdit}>{tc.dutiesEdit}</Text>
        </Pressable>
      </View>
      <View style={styles.chips}>
        {dutyRules(secretary).map((rule) => (
          <View
            key={rule.key}
            style={styles.chip}
            aria-label={`${rule.title}${rule.on ? "" : ` (${t.duties.off})`}`}
          >
            <View
              style={[
                styles.chipDot,
                { backgroundColor: rule.on ? DUTY_COLORS[rule.key] : colors["border-strong"] },
              ]}
            />
            <Text style={[styles.chipText, !rule.on && styles.dutyOff]}>{rule.title}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * « Ce qu'elle fait pour vous » en détail (F-277, ADR 0473), dans les réglages : les cinq règles
 * avec leur explication.
 */
function Duties({ secretary }: { secretary: Included }) {
  const d = t.duties;
  const words = secretaryWords(secretary.settings.voice);
  return (
    <FicheCard padding={4.5} gap={3}>
      <Text style={styles.cardTitle}>{d.title(words.il)}</Text>
      {dutyRules(secretary).map((rule) => (
        <View
          key={rule.key}
          style={styles.duty}
          aria-label={`${rule.title}. ${rule.text}${rule.on ? "" : ` (${d.off})`}`}
        >
          <View
            style={[
              styles.dutyDot,
              { backgroundColor: rule.on ? DUTY_COLORS[rule.key] : colors["border-strong"] },
            ]}
          />
          <View style={styles.callText}>
            <Text style={[styles.dutyTitle, !rule.on && styles.dutyOff]}>{rule.title}</Text>
            <Text style={styles.meta}>{rule.text}</Text>
          </View>
        </View>
      ))}
    </FicheCard>
  );
}

/** Avatar rond d'une voix (F-273), chargé depuis le site ; texte alternatif : le prénom. */
function VoiceAvatar({ voice, size }: { voice: SecretaryVoice; size: number }) {
  return (
    <Image
      source={{ uri: `${SITE}${voice.avatar}` }}
      alt={voice.name}
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
    />
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  headTitle: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  gear: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  switchText: { flex: 1, fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  switchTrack: { width: 46, height: 28, borderRadius: 14, padding: 3, flexDirection: "row" },
  switchTrackOn: { backgroundColor: "#22c55e", justifyContent: "flex-end" },
  switchTrackOff: { backgroundColor: colors["border-strong"], justifyContent: "flex-start" },
  switchKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: "#ffffff" },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors["warning-soft"],
  },
  bannerText: { flex: 1, fontFamily: font.regular, fontSize: 13.5, color: colors.foreground },
  bannerStrong: { fontFamily: font.bold },
  chipsCard: {
    gap: 10,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipsHead: { flexDirection: "row", alignItems: "center" },
  chipsTitle: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 13,
    color: colors["muted-foreground"],
  },
  chipsEdit: { fontFamily: font.semibold, fontSize: 13, color: colors["primary-strong"] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 15,
    backgroundColor: colors.background,
  },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontFamily: font.semibold, fontSize: 12.5, color: colors.foreground },
  group: { gap: 6 },
  groupTitle: {
    fontFamily: font.semibold,
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: colors["muted-foreground"],
    paddingHorizontal: 4,
  },
  groupCard: {
    overflow: "hidden",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: 12,
    backgroundColor: colors.surface,
  },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
    paddingLeft: 14,
  },
  rowDot: { width: 8, height: 8, borderRadius: 4 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowName: { flexShrink: 1, fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  rowSummary: { fontFamily: font.regular, fontSize: 13.5, color: colors.label },
  rowCall: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-softer"],
  },
  hint: {
    fontFamily: font.regular,
    fontSize: 12,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
  back: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  duty: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  dutyDot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  dutyTitle: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: colors.foreground },
  dutyOff: { color: colors["muted-foreground"] },
  reset: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  lineBlock: { gap: spacing(3) },
  lineHead: { flexDirection: "row", alignItems: "center", gap: 14 },
  lineDot: {
    position: "absolute",
    right: 0,
    bottom: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: colors.background,
  },
  pauseButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 9999,
    alignSelf: "flex-start",
  },
  pauseOff: { backgroundColor: colors["primary-soft"] },
  pauseOn: { backgroundColor: colors.primary },
  pauseText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  lineCard: {
    backgroundColor: colors.foreground,
    borderRadius: 24,
    padding: 22,
    gap: 12,
  },
  lineCardTitle: { fontFamily: font.display, fontSize: 18, color: colors["primary-foreground"] },
  lineNumber: {
    fontFamily: font.bold,
    fontSize: 22,
    letterSpacing: 0.4,
    color: colors["primary-foreground"],
  },
  lineRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  lineWaitingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors["warning-soft"],
  },
  lineSoft: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors["primary-soft"],
    flexShrink: 1,
  },
  lineLinks: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 8 },
  lineLink: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-foreground"] },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.label },
  soft: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  cardTitle: {
    fontFamily: font.display,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  figures: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  figure: {
    flexGrow: 1,
    flexBasis: "30%",
    gap: 2,
    padding: spacing(3),
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  figureValue: {
    fontFamily: font.display,
    fontSize: 26,
    letterSpacing: -0.8,
    color: colors.foreground,
  },
  figureLabel: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors["muted-foreground"],
  },
  call: {
    gap: spacing(3),
    padding: spacing(3.5),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  callDone: { opacity: 0.8 },
  callHead: { flexDirection: "row", gap: spacing(3) },
  callIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  iconPrimary: { backgroundColor: colors["primary-soft"] },
  iconSuccess: { backgroundColor: colors["success-soft"] },
  callText: { flex: 1, gap: 3 },
  callWho: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing(2) },
  callName: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  callState: { fontFamily: font.semibold, fontSize: 14, color: colors.label },
  reason: { fontFamily: font.regular, fontSize: 14.5, lineHeight: 21, color: colors.label },
  meta: { fontFamily: font.regular, fontSize: 12.5, color: colors["muted-foreground"] },
  success: { color: colors.success },
  danger: { color: colors.danger },
  warning: { color: colors.warning },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  actionGhost: { backgroundColor: "transparent" },
  callWhen: { marginLeft: "auto" },
  action: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 42,
    paddingHorizontal: spacing(3.5),
    borderRadius: 21,
  },
  actionPrimary: { flex: 1, backgroundColor: colors.primary },
  actionOutline: {
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  actionText: { fontFamily: font.semibold, fontSize: 13.5, color: colors.foreground },
  actionTextPrimary: { color: colors["primary-foreground"] },
  pressed: { opacity: 0.75 },
  identity: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  state: { fontFamily: font.semibold, fontSize: 13 },
  gauge: { gap: spacing(1.5) },
  gaugeHead: { flexDirection: "row", justifyContent: "space-between", gap: spacing(3) },
  gaugeLabel: { fontFamily: font.bold, fontSize: 13, color: colors.foreground },
  block: { gap: spacing(1.5) },
  label: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  hours: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(3.5),
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  hoursTitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  legend: { marginBottom: spacing(0.5) },
  voice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingRight: 10,
    paddingLeft: 14,
    margin: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  voiceSelected: {
    margin: 0,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors["primary-softer"],
  },
  voiceChoice: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  voiceName: { fontFamily: font.bold, fontSize: 15.5, color: colors.foreground },
  voiceKind: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  listen: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    minWidth: 104,
    paddingHorizontal: spacing(3.5),
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  listenText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  avatar: { backgroundColor: colors["primary-softer"] },
  greeting: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  greetingTitle: {
    fontFamily: font.semibold,
    fontSize: 12.5,
    color: colors["muted-foreground"],
  },
  greetingText: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.foreground,
  },
});

// Patron et chef d'équipe (ADR 0241), comme sur le site.
export default withTeamPermission("secretary", SecretaryScreen);
