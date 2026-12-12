import {
  SECRETARY_GREETING_MAX,
  SECRETARY_SPOKEN_NAME_MAX,
  SECRETARY_VOICES,
  callAppointment,
  callOutcome,
  callReason,
  defaultSecretaryGreeting,
  isSecretaryTodoOutcome,
  maskCallerPhone,
  secretaryCallPrimary,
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
  CalendarClock,
  CalendarDays,
  Check,
  ChevronRight,
  MessageSquareText,
  Pause,
  Phone,
  Play,
  RotateCcw,
  type LucideIcon,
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
  PillTabs,
} from "@/components/pro/fiche-kit";
import { SecretaryTestCall } from "@/components/pro/secretary-test-call";
import { ProgressBar, SwitchCard, ToolField } from "@/components/pro/tools-kit";
import { Segmented } from "@/components/segmented";
import { withTeamPermission } from "@/components/team-gate";
import { ExampleLock } from "@/components/examples";
import { fr } from "@/i18n/fr";
import { env } from "@/lib/env";
import { useExamplesActive } from "@/lib/examples";
import { parisDateTime } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { OUTCOME_TONES, callRequestSms, callWhen as when } from "@/lib/secretary-calls";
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
    return <Settings secretary={secretary} view={view} onView={setView} onSaved={reload} />;
  }

  const rows = view === "all" ? secretary.all : secretary.todo;
  return (
    <FicheScreen onRefresh={reload}>
      <PageHead title={t.title} />
      <LineHead secretary={secretary} onChanged={reload} />
      <Figures secretary={secretary} />
      <Duties secretary={secretary} onSettings={() => setView("settings")} />
      <Tabs secretary={secretary} view={view} onView={setView} />
      {rows.length === 0 ? (
        <Text style={styles.text}>{view === "all" ? tc.allEmpty : t.todoEmpty}</Text>
      ) : (
        rows.map((call) => (
          <CallCard key={call.id} call={call} secretary={secretary} onChanged={reload} />
        ))
      )}
    </FicheScreen>
  );
}

const tl = t.line;
const verifiedDay = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});

/**
 * En-tête de la secrétaire sur la ligne (F-275, ADR 0471, maquette « Main ») : avatar de la voix
 * et pastille, état, « Mettre en pause » / « Reprendre », puis la carte sombre « Votre ligne » et
 * ses liens vers « Brancher ma ligne ».
 */
function LineHead({
  secretary,
  onChanged,
}: {
  secretary: Included;
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const examples = useExamplesActive();
  const { line } = secretary;
  const voice = secretaryVoice(secretary.settings.voice);
  const words = secretaryWords(voice.key);
  const state = line ? secretaryLineState(line) : "non_branchee";
  const paused = line?.paused ?? false;
  const status = !line
    ? null
    : paused
      ? tl.statusPaused(words.il)
      : state === "verifiee" && line.mode
        ? tl.statusOn(line.mode, voice.tone)
        : state === "attente"
          ? tl.statusWaiting
          : tl.statusOff(words.il);

  async function togglePause() {
    haptic.select();
    setBusy(true);
    const ok = await setSecretaryPaused(!paused);
    await onChanged();
    setBusy(false);
    if (!ok) toast.info(fr.errors.generic);
  }

  const open = (params: Record<string, string> = {}) =>
    router.push({ pathname: "/pro-secretaire-brancher", params });

  return (
    <View style={styles.lineBlock}>
      <View style={styles.lineHead}>
        <View>
          <VoiceAvatar voice={voice} size={56} />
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
          <Text style={styles.cardTitle}>{tl.headTitle(voice.name)}</Text>
          {status ? <Text style={styles.soft}>{status}</Text> : null}
        </View>
      </View>
      {line && !examples ? (
        <Pressable
          role="button"
          aria-label={paused ? tl.resume : tl.pause}
          disabled={busy}
          onPress={() => void togglePause()}
          style={({ pressed }) => [
            styles.pauseButton,
            paused ? styles.pauseOn : styles.pauseOff,
            (pressed || busy) && styles.pressed,
          ]}
        >
          {paused ? (
            <Play size={16} color={colors["primary-foreground"]} />
          ) : (
            <Pause size={16} color={colors["primary-strong"]} />
          )}
          <Text style={[styles.pauseText, paused && styles.actionTextPrimary]}>
            {paused ? tl.resume : tl.pause}
          </Text>
        </Pressable>
      ) : null}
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
    </View>
  );
}

/** Chiffres de la semaine (F-276) : appels pris, rendez-vous posés, démarchages, minutes. */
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
      {cell(week.appels, tc.week.calls)}
      {cell(week.rendez_vous, tc.week.appointments)}
      {cell(week.demarchages, tc.week.prospecting)}
      {cell(gauge.usedMinutes, tc.week.minutes(total), gauge.level === "epuise")}
    </View>
  );
}

function Tabs({
  secretary,
  view,
  onView,
}: {
  secretary: Included;
  view: View_;
  onView: (view: View_) => void;
}) {
  return (
    <PillTabs<View_>
      label={t.tabsLabel}
      options={[
        { value: "todo", label: tc.tabs.todo, badge: secretary.todo.length || undefined },
        { value: "all", label: tc.tabs.all },
        { value: "settings", label: tc.tabs.settings },
      ]}
      value={view}
      onChange={onView}
    />
  );
}

/**
 * Un appel (F-276, maquette « Ma secrétaire ») : étiquette, nom, commune, numéro masqué, quand, le
 * résumé, puis « Rappeler » ou « Voir le RDV », « Créer la demande » et « Traité ». Le nom ouvre la
 * fiche de l'appel.
 */
function CallCard({
  call,
  secretary,
  onChanged,
}: {
  call: SecretaryCall;
  secretary: Included;
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const examples = useExamplesActive();
  const outcome = callOutcome(call);
  const appointment = callAppointment(call);
  const primary = secretaryCallPrimary(outcome, appointment, call.caller_phone);
  const todo = isSecretaryTodoOutcome(outcome);
  const done = call.done_at !== null;
  const reason = callReason(call);
  const name = call.caller_name ?? tc.anonymous;
  const request = todo ? callRequestSms(call, secretary.artisanId, secretary.company) : null;
  const meta = [
    call.city,
    call.caller_phone ? maskCallerPhone(call.caller_phone) : tc.hiddenNumber,
    call.channel === "essai" ? tc.trial : null,
  ]
    .filter(Boolean)
    .join(" · ");

  async function toggle() {
    haptic.select();
    setBusy(true);
    const ok = await markSecretaryCall(call.id, !done);
    await onChanged();
    setBusy(false);
    if (!ok) toast.info(fr.errors.generic);
  }

  const action = (
    ActionIcon: LucideIcon,
    label: string,
    onPress: () => void,
    tone: "primary" | "outline" | "ghost" = "outline",
  ) => (
    <Pressable
      role="button"
      aria-label={label}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        tone === "primary"
          ? styles.actionPrimary
          : tone === "outline"
            ? styles.actionOutline
            : styles.actionGhost,
        (pressed || busy) && styles.pressed,
      ]}
    >
      <ActionIcon
        size={16}
        strokeWidth={2.2}
        color={tone === "primary" ? colors["primary-foreground"] : colors.foreground}
      />
      <Text style={[styles.actionText, tone === "primary" && styles.actionTextPrimary]}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.call, done && styles.callDone]}>
      <View style={styles.callWho}>
        <FicheTag text={tc.tags[outcome] ?? ""} tone={OUTCOME_TONES[outcome]} />
        <Text style={[styles.meta, styles.callWhen]}>{when(call.started_at)}</Text>
      </View>
      <Tappable
        onPress={() => router.push({ pathname: "/pro-secretaire-appel", params: { id: call.id } })}
        role="link"
        aria-label={tc.open(name)}
      >
        <View style={styles.callText}>
          <View style={styles.callWho}>
            <Text style={styles.callName}>{name}</Text>
            <ChevronRight size={16} color={colors["muted-foreground"]} />
          </View>
          <Text style={styles.meta}>{meta}</Text>
        </View>
      </Tappable>
      <Text style={styles.reason}>{call.summary ?? (reason ? `« ${reason} »` : tc.noSummary)}</Text>
      <ExampleLock locked={examples}>
        <View style={styles.actions}>
          {primary === "rdv" && appointment
            ? action(
                CalendarDays,
                tc.seeAppointment,
                () =>
                  router.push({
                    pathname: "/pro-agenda",
                    params: { semaine: parisDateTime(appointment).date },
                  }),
                "primary",
              )
            : primary === "rappeler" && call.caller_phone
              ? action(
                  Phone,
                  tc.callBack,
                  () => void Linking.openURL(`tel:${call.caller_phone}`),
                  "primary",
                )
              : null}
          {request
            ? action(MessageSquareText, tc.createRequest, () => void Linking.openURL(request))
            : null}
          {todo || done
            ? action(
                done ? RotateCcw : Check,
                done ? tc.markTodo : tc.markDone,
                () => void toggle(),
                "ghost",
              )
            : null}
        </View>
      </ExampleLock>
    </View>
  );
}

/** Réglages et essai : la carte de la secrétaire, puis ce qu'elle annonce et ce qu'elle peut faire. */
function Settings({
  secretary,
  view,
  onView,
  onSaved,
}: {
  secretary: Included;
  view: View_;
  onView: (view: View_) => void;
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
      <PageHead title={t.title} />
      <Tabs secretary={secretary} view={view} onView={onView} />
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

/**
 * « Ce qu'elle fait pour vous » (F-277, ADR 0473, maquette « Main ») : les cinq règles d'après les
 * réglages réels, et « Tout régler » vers les réglages.
 */
function Duties({ secretary, onSettings }: { secretary: Included; onSettings: () => void }) {
  const d = t.duties;
  const s = secretary.settings;
  const words = secretaryWords(s.voice);
  const visit = t.settings.visitChoices[s.visitMinutes] ?? "";
  const rules = [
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
  return (
    <FicheCard padding={4.5} gap={3}>
      <Text style={styles.cardTitle}>{d.title(words.il)}</Text>
      {rules.map((rule) => (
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
      <Pressable
        role="link"
        onPress={onSettings}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Text style={styles.reset}>{d.link}</Text>
      </Pressable>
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
    flexBasis: "45%",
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
