import {
  callOutcome,
  isSecretaryTodoOutcome,
  nationalCallerPhone,
  secretaryLineState,
  secretarySetup,
  secretaryVoice,
  secretaryWords,
  type SecretaryVoiceKey,
} from "@menao/core";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { Check, Phone, RotateCcw, Settings as SettingsIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Swipe } from "@/components/list-kit";
import { PageHead } from "@/components/pro/dossier-kit";
import {
  FicheButton,
  FicheCard,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
  PillTabs,
} from "@/components/pro/fiche-kit";
import { VoicePicker } from "@/components/pro/secretary-settings";
import { SecretarySetupCard } from "@/components/pro/secretary-setup";
import { ProgressBar } from "@/components/pro/tools-kit";
import { VoiceAvatar } from "@/components/pro/voice-avatar";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { saveAssistant, useAssistant } from "@/lib/assistant";
import { useExamplesActive } from "@/lib/examples";
import { formatDayLabel, formatTime } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { OUTCOME_TONES, callText } from "@/lib/secretary-calls";
import {
  loadSecretary,
  markSecretaryCall,
  setSecretaryPaused,
  type Secretary,
  type SecretaryCall,
} from "@/lib/secretary";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proSecretary;
const tc = fr.proSecretaryCalls;
const { colors, font, spacing } = theme;
type CallsView = "todo" | "done" | "all";
/** Appels montrés à la fois ; « Voir plus d'appels » en montre 20 de plus (V2, F-280). */
const PAGE_SIZE = 20;
type Included = Extract<Secretary, { included: true }>;

/**
 * Rubrique « Appels » dans l'application (lot 68, ADR 0362), comme sur le site (ADR 0244) : ce
 * qu'il reste à faire pour qu'elle réponde, les appels à traiter et leur historique, la semaine, ce
 * qu'elle fait. Ses réglages ont leur écran (F-455). Patron et chef d'équipe. Aucun achat : ni
 * « Recharger », ni lien vers les formules (règle 10).
 */
function SecretaryScreen() {
  const [secretary, reload] = useFocusData(loadSecretary);
  const [view, setView] = useState<CallsView>("todo");
  const [shown, setShown] = useState(PAGE_SIZE);
  const examples = useExamplesActive();
  const who = useAssistant();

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
          <Text style={styles.cardTitle}>{t.notIncluded.title(who.name)}</Text>
          <Text style={styles.text}>{t.notIncluded.text(who.Il)}</Text>
          <Text style={styles.soft}>{t.notIncluded.note}</Text>
        </FicheCard>
        <ChooseAssistant />
      </FicheScreen>
    );
  }
  // Comme sur le site (F-454, ADR 0616) : ce qu'il reste à faire pour qu'elle réponde, puis les
  // appels, puis la semaine et ce qu'elle fait. Glisser un appel vers la gauche le marque traité.
  const { line, settings } = secretary;
  const voice = secretaryVoice(settings.voice);
  const words = secretaryWords(settings.voice);
  const setup =
    line && !line.paused ? secretarySetup({ hours: secretary.hours.length > 0, line }) : null;
  const rows =
    view === "todo"
      ? secretary.todo
      : view === "done"
        ? secretary.all.filter((call) => call.done_at !== null)
        : secretary.all;
  const visible = rows.slice(0, shown);
  const swipeable = !examples && rows.some((call) => markable(call));
  return (
    <FicheScreen onRefresh={reload}>
      <Head secretary={secretary} />
      <PauseSwitch secretary={secretary} onChanged={reload} />
      {setup?.next ? (
        <SecretarySetupCard
          steps={setup.steps}
          next={setup.next}
          name={voice.name}
          il={words.il}
          la={words.le}
          available={line?.target !== null}
          onChanged={reload}
        />
      ) : null}
      <PillTabs<CallsView>
        label={t.tabsLabel}
        options={[
          { value: "todo", label: tc.tabsShort.todo, badge: secretary.todo.length || undefined },
          { value: "done", label: tc.tabsShort.done },
          { value: "all", label: tc.tabsShort.all },
        ]}
        value={view}
        onChange={(next) => {
          setView(next);
          setShown(PAGE_SIZE);
        }}
      />
      {rows.length === 0 ? (
        <Text style={styles.empty}>
          {view === "todo"
            ? tc.todoEmpty(voice.name)
            : view === "done"
              ? tc.doneEmpty
              : tc.allEmpty}
        </Text>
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
      <Week secretary={secretary} />
      <DutyChips secretary={secretary} />
    </FicheScreen>
  );
}

/** L'assistant se choisit dans toutes les formules (F-459, ADR 0623) : à l'écrit, il est déjà là. */
function ChooseAssistant() {
  const { voice } = useAssistant();
  const [picked, setPicked] = useState<SecretaryVoiceKey | null>(null);
  return (
    <FicheCard padding={4.5} gap={3}>
      <Text role="heading" style={styles.cardTitle}>
        {t.settings.voice.legend}
      </Text>
      <VoicePicker
        value={picked ?? voice.key}
        onChange={(key) => {
          setPicked(key);
          void saveAssistant(key).then((ok) => {
            if (ok) return;
            setPicked(null);
            toast.info(fr.errors.generic);
          });
        }}
      />
    </FicheCard>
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

/** En-tête (V2, F-280) : l'avatar et sa pastille, le prénom, l'état en une ligne, la roue. */
function Head({ secretary }: { secretary: Included }) {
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
              // Verte seulement quand elle répond vraiment ; les exemples n'ont pas de ligne.
              backgroundColor: paused
                ? colors.danger
                : !line || state === "verifiee"
                  ? "#22c55e"
                  : state === "attente"
                    ? colors.warning
                    : colors["border-strong"],
            },
          ]}
        />
      </View>
      <View style={styles.callText}>
        <Text role="heading" aria-level={1} style={styles.headTitle}>
          {t.title}
        </Text>
        <Text style={styles.soft}>{`${voice.name} · ${status}`}</Text>
        {line && secretary.gauge.level === "epuise" ? (
          <Text style={[styles.soft, styles.warning]}>
            {tc.noMinutes(secretaryWords(secretary.settings.voice).il)}
          </Text>
        ) : null}
      </View>
      <Pressable
        role="button"
        aria-label={tc.settingsLabel(voice.name)}
        onPress={() => {
          haptic.select();
          router.push("/pro-secretaire-reglages");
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
  // Rien à mettre en pause tant que la ligne n'est pas branchée (F-424).
  if (!line || examples || secretaryLineState(line) === "non_branchee") return null;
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

/** La semaine en trois chiffres et les minutes du mois, sous les appels (F-276, F-454). */
function Week({ secretary }: { secretary: Included }) {
  const { week, gauge } = secretary;
  const total = gauge.includedMinutes + gauge.topUpMinutes;
  const figures = [
    [week.appels, tc.figuresShort.calls],
    [week.rendez_vous, tc.figuresShort.appointments],
    [week.demarchages, tc.figuresShort.prospecting],
  ] as const;
  return (
    <View style={styles.week} role="group" aria-label={tc.weekLabel}>
      <Text style={styles.weekTitle}>{tc.weekLabel}</Text>
      <View style={styles.figures}>
        {figures.map(([value, label]) => (
          <View key={label(2)} style={styles.figure}>
            <Text style={styles.figureValue}>{value}</Text>
            <Text style={styles.figureLabel}>{label(value)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.minutes}>
        <Text style={styles.soft}>{tc.figuresShort.minutes(gauge.usedMinutes, total)}</Text>
        {total > 0 ? (
          <View style={styles.minutesBar}>
            <ProgressBar
              value={gauge.usedMinutes}
              target={total}
              label={t.minutesLabel}
              track={colors["primary-soft"]}
              height={6}
              color={
                gauge.level === "epuise"
                  ? colors.danger
                  : gauge.level === "alerte"
                    ? colors.warning
                    : colors.primary
              }
            />
          </View>
        ) : null}
      </View>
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
  const name = call.caller_name ?? (nationalCallerPhone(call.caller_phone) || tc.anonymous);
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
              {callText(call)}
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

/** Pastilles de la maquette « Main » (F-277) ; gris quand la règle est coupée. */
const DUTY_COLORS = {
  rdv: "#4869f6",
  urgence: "#ef4444",
  sms: "#22c55e",
  demarchage: "#f59e0b",
  horaires: "#8b93a1",
} as const;

/** Les cinq règles de la secrétaire d'après ses réglages réels (F-277, ADR 0473). */
function dutyRules({ settings: s }: Included) {
  const rule = (key: "rdv" | "urgence" | "sms" | "demarchage" | "horaires", on: boolean) => ({
    key,
    on,
    title: t.duties[key][on ? "on" : "off"],
  });
  return [
    rule("rdv", s.canBook),
    rule("urgence", s.transferUrgent),
    rule("sms", s.smsCaller),
    rule("demarchage", s.screenSpam),
    rule("horaires", s.announceClosed),
  ];
}

/**
 * « Ce qu'elle fait pour vous » en pastilles (V2, F-280), sur la page des appels : une pastille
 * par règle (grise si coupée), et « Modifier » vers les réglages.
 */
function DutyChips({ secretary }: { secretary: Included }) {
  const words = secretaryWords(secretary.settings.voice);
  return (
    <View style={styles.chipsCard}>
      <View style={styles.chipsHead}>
        <Text style={styles.chipsTitle}>{t.duties.title(words.il)}</Text>
        <Pressable
          role="link"
          onPress={() => router.push("/pro-secretaire-reglages")}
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
  chipsCard: {
    gap: 12,
    padding: spacing(4.5),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  chipsHead: { flexDirection: "row", alignItems: "center" },
  chipsTitle: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 15,
    color: colors.foreground,
  },
  chipsEdit: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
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
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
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
  dutyOff: { color: colors["muted-foreground"] },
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
  figures: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  figure: { flex: 1, minWidth: 0, gap: 2 },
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
  callDone: { opacity: 0.8 },
  callText: { flex: 1, gap: 3 },
  meta: { fontFamily: font.regular, fontSize: 12.5, color: colors["muted-foreground"] },
  warning: { color: colors.warning },
  callWhen: { marginLeft: "auto" },
  pressed: { opacity: 0.75 },
  empty: {
    paddingHorizontal: 4,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.label,
  },
  week: {
    gap: spacing(3),
    padding: spacing(4.5),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  weekTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  minutes: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingTop: spacing(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  minutesBar: { flex: 1 },
});

// Patron et chef d'équipe (ADR 0241), comme sur le site.
export default withTeamPermission("secretary", SecretaryScreen);
