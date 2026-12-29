import {
  SECRETARY_GREETING_MAX,
  SECRETARY_INSTRUCTIONS_MAX,
  SECRETARY_SPOKEN_NAME_MAX,
  SECRETARY_VOICES,
  defaultSecretaryGreeting,
  hoursPhrase,
  parisToday,
  phoneToE164,
  secretaryGreeting,
  secretaryGreetingNoted,
  secretaryVoice,
  secretaryWords,
  toggleInstruction,
  type SecretaryVoice,
  type SecretaryVoiceKey,
} from "@menao/core";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { router } from "expo-router";
import {
  Brain,
  CalendarDays,
  Check,
  MessageCircle,
  NotebookPen,
  Pause,
  PhoneCall,
  Play,
  Plus,
} from "lucide-react-native";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ExampleLock } from "@/components/examples";
import { FicheButton } from "@/components/pro/fiche-kit";
import { Fold, FoldGroup, FoldRow } from "@/components/pro/fold";
import { DateField, ToolField, ToolSwitch } from "@/components/pro/tools-kit";
import { VoiceAvatar } from "@/components/pro/voice-avatar";
import { Segmented } from "@/components/segmented";
import { fr } from "@/i18n/fr";
import { useAgentAvailable } from "@/lib/agent";
import { env } from "@/lib/env";
import { formatDay, formatPhone } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { saveSecretaryNotice, type Secretary, type SecretarySettings } from "@/lib/secretary";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proSecretary.settings;
const tq = t.quick;
const { colors, font, radius, spacing } = theme;
const VISITS = [30, 60, 90, 120] as const;
/** Extraits des voix, servis par le site (F-273). */
const SITE = new URL(env.siteUrl).origin;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** « Écrit » : le texte change à l'écran, il part quand on quitte son champ. */
type Change = (patch: Partial<SecretarySettings>, written?: boolean) => void;

/**
 * Réglages de la secrétaire en cinq lignes, comme sur le site (F-424, F-454, ADR 0592 et 0616) : sa
 * voix, sa première phrase, vos rendez-vous, ce qu'elle peut faire pendant l'appel, ce qu'elle doit
 * savoir. Chaque ligne dit ce qui est réglé et s'ouvre pour le changer ; tout s'enregistre aussitôt.
 */
export function SecretarySettingsLines({
  secretary,
  values,
  change,
  commit,
  onNoticeSaved,
  locked,
}: {
  secretary: Extract<Secretary, { included: true }>;
  values: SecretarySettings;
  change: Change;
  /** Champ quitté : le texte part. */
  commit: () => void;
  /** Consigne du jour enregistrée : le résumé de sa ligne se relit. */
  onNoticeSaved: () => Promise<void>;
  /** Mode exemples : tout se lit, rien ne change. */
  locked: boolean;
}) {
  const [today] = useState(parisToday);
  const [spoken, setSpoken] = useState(Boolean(values.spokenName));
  const [phoneWrong, setPhoneWrong] = useState(false);
  const { company, hours, notice, trades } = secretary;
  // Phrases accordées à la voix choisie (F-273) : « Elle »/« Il », « la »/« le ».
  const words = secretaryWords(values.voice);
  const voice = secretaryVoice(values.voice);
  const spokenAs = values.displayName.trim() || company;
  const defaultGreeting = defaultSecretaryGreeting(spokenAs, voice.name);
  const greeting = secretaryGreetingNoted(secretaryGreeting(values.greeting, spokenAs, voice.name));
  const allowed = [
    values.transferUrgent && tq.can.urgence,
    values.smsCaller && tq.can.sms,
    values.screenSpam && tq.can.demarchage,
    values.announceClosed && tq.can.horaires,
  ].filter((text) => text !== false);
  // Une consigne dont la date est passée n'est plus donnée à la secrétaire.
  const noticeOver = Boolean(notice?.text && notice.until && notice.until < today);
  const ideas = [...t.ideas.common, ...trades.flatMap((trade) => t.ideas.byTrade[trade] ?? [])];

  // Sa mémoire et ses points du matin se règlent chez elle, derrière son portrait (F-472).
  const agent = useAgentAvailable();
  return (
    <FoldGroup>
      <SettingLine
        locked={locked}
        visual={<VoiceAvatar voice={voice} size={40} />}
        title={t.voice.legend}
        detail={t.voice.detail(voice.name, voice.tone)}
      >
        <VoicePicker value={values.voice} onChange={(key) => change({ voice: key })} />
      </SettingLine>

      <SettingLine
        locked={locked}
        icon={MessageCircle}
        title={t.greetingTitle}
        detail={`« ${greeting} »`}
        brief
      >
        <View style={styles.block}>
          <ToolField
            label={t.greetingLabel}
            value={values.greeting ?? defaultGreeting}
            onChangeText={(text) => change({ greeting: text }, true)}
            onBlur={commit}
            multiline
            numberOfLines={3}
            maxLength={SECRETARY_GREETING_MAX}
            hint={t.greetingHint}
          />
          {values.greeting !== null && values.greeting !== defaultGreeting ? (
            <TextButton label={t.greetingReset} onPress={() => change({ greeting: null })} />
          ) : null}
        </View>
        <ToolField
          label={t.displayName}
          value={values.displayName}
          onChangeText={(displayName) => change({ displayName }, true)}
          onBlur={commit}
          maxLength={80}
          hint={t.displayNameHint(company)}
        />
        {spoken ? (
          <ToolField
            label={t.spokenName}
            value={values.spokenName}
            onChangeText={(spokenName) => change({ spokenName }, true)}
            onBlur={commit}
            maxLength={SECRETARY_SPOKEN_NAME_MAX}
            hint={t.spokenNameHint}
          />
        ) : (
          <TextButton label={tq.spokenAsk} onPress={() => setSpoken(true)} />
        )}
      </SettingLine>

      <SettingLine
        locked={locked}
        icon={CalendarDays}
        title={tq.bookTitle}
        detail={
          values.canBook
            ? hours.length > 0
              ? tq.booksSome(t.visitChoices[values.visitMinutes] ?? "")
              : null
            : tq.booksNone(words.Il)
        }
        alert={values.canBook && hours.length === 0 ? tq.hoursNone : null}
      >
        <Toggle
          name="rdv"
          value={values.canBook}
          onChange={(canBook) => change({ canBook })}
          first
        />
        {values.canBook ? (
          <>
            <View style={[styles.hours, styles.separated]}>
              <View style={styles.grow}>
                <Text style={styles.label}>{tq.hours}</Text>
                <Text style={[styles.text, hours.length === 0 && styles.warning]}>
                  {hours.length > 0 ? capitalize(hoursPhrase(hours)) : tq.hoursNone}
                </Text>
              </View>
              <TextButton
                label={hours.length > 0 ? tq.edit : tq.choose}
                onPress={() => router.push("/pro-disponibilites")}
              />
            </View>
            <View style={[styles.block, styles.separated]}>
              <Text style={styles.label}>{t.visit}</Text>
              <Segmented
                label={t.visit}
                options={VISITS.map((value) => ({
                  value,
                  label: t.visitChoices[value] ?? String(value),
                }))}
                value={values.visitMinutes}
                onChange={(visitMinutes) => change({ visitMinutes })}
              />
            </View>
          </>
        ) : null}
      </SettingLine>

      <SettingLine
        locked={locked}
        icon={PhoneCall}
        title={tq.callTitle(words.il)}
        detail={allowed.length > 0 ? capitalize(allowed.join(", ")) : tq.canNone}
        alert={values.transferUrgent && phoneWrong ? t.urgentPhoneInvalid : null}
      >
        <Toggle
          name="urgence"
          value={values.transferUrgent}
          onChange={(transferUrgent) => change({ transferUrgent })}
          first
        />
        {values.transferUrgent ? (
          <View style={styles.inset}>
            {values.transferNight === undefined ? null : (
              <Toggle
                name="nuit"
                value={values.transferNight}
                onChange={(transferNight) => change({ transferNight })}
                first
              />
            )}
            <ToolField
              label={t.urgentPhone}
              value={values.urgentPhone}
              onChangeText={(urgentPhone) => change({ urgentPhone }, true)}
              onBlur={() => {
                setPhoneWrong(!validPhone(values.urgentPhone));
                commit();
              }}
              keyboardType="phone-pad"
              autoComplete="tel"
              error={phoneWrong ? t.urgentPhoneInvalid : undefined}
              hint={t.urgentPhoneHint(
                secretary.line?.line ? formatPhone(secretary.line.line) : null,
              )}
            />
          </View>
        ) : null}
        <Toggle
          name="sms"
          value={values.smsCaller}
          onChange={(smsCaller) => change({ smsCaller })}
        />
        <Toggle
          name="demarchage"
          value={values.screenSpam}
          onChange={(screenSpam) => change({ screenSpam })}
        />
        <Toggle
          name="horaires"
          value={values.announceClosed}
          onChange={(announceClosed) => change({ announceClosed })}
        />
      </SettingLine>

      <SettingLine
        locked={locked}
        icon={NotebookPen}
        title={t.knowTitle(words.il)}
        detail={
          noticeOver && notice?.until
            ? tq.nowOver(formatDay(notice.until))
            : notice?.text || values.instructions.trim() || t.knowText
        }
        brief
      >
        {notice?.text || values.instructions.trim() ? (
          <Text style={styles.text}>{t.knowText}</Text>
        ) : null}
        {notice ? (
          <NoticeField notice={notice} today={today} over={noticeOver} onSaved={onNoticeSaved} />
        ) : null}
        <View style={styles.block}>
          <Text style={styles.label}>{tq.ideasTitle}</Text>
          <View style={styles.ideas}>
            {ideas.map((idea) => {
              const on = values.instructions.includes(idea);
              const next = toggleInstruction(values.instructions, idea);
              const Icon = on ? Check : Plus;
              return (
                <Pressable
                  key={idea}
                  role="checkbox"
                  aria-checked={on}
                  // Plus de place dans les consignes : la phrase ne peut pas s'ajouter.
                  disabled={next === values.instructions}
                  onPress={() => {
                    haptic.select();
                    change({ instructions: next });
                  }}
                  style={({ pressed }) => [
                    styles.idea,
                    on && styles.ideaOn,
                    (pressed || next === values.instructions) && styles.pressed,
                  ]}
                >
                  <Icon
                    size={15}
                    strokeWidth={on ? 3 : 2}
                    color={on ? colors["primary-strong"] : colors.label}
                  />
                  <Text style={styles.ideaText}>{idea}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <ToolField
          label={tq.ownTitle}
          value={values.instructions}
          onChangeText={(instructions) => change({ instructions }, true)}
          onBlur={commit}
          multiline
          numberOfLines={4}
          maxLength={SECRETARY_INSTRUCTIONS_MAX}
          placeholder={t.instructionsHint}
        />
      </SettingLine>
      {agent && !locked ? (
        <FoldRow
          icon={Brain}
          title={fr.proAgent.memory.notes(voice.name)}
          detail={t.quick.assistantDetail}
          onPress={() => router.push({ pathname: "/pro-assistante", params: { reglages: "1" } })}
        />
      ) : null}
    </FoldGroup>
  );
}

/** Une ligne de réglages : dans les exemples, elle s'ouvre et se lit, sans rien changer. */
const SettingLine = ({
  locked,
  children,
  ...line
}: ComponentProps<typeof Fold> & { locked: boolean }) => (
  <Fold {...line}>
    <ExampleLock locked={locked}>{children}</ExampleLock>
  </Fold>
);

/** Portable des urgences : vide (la ligne branchée) ou un vrai numéro. */
const validPhone = (phone: string) => phone.trim() === "" || phoneToE164(phone) !== null;

/**
 * Enregistrement automatique des réglages : un seul envoi à la fois, le dernier état l'emporte. Un
 * texte écrit part quand on quitte son champ, ou l'écran. Un échec se dit et se rejoue.
 */
export function useSecretaryAutosave(
  loaded: SecretarySettings,
  save: (values: SecretarySettings) => Promise<string | null>,
) {
  const [source, setSource] = useState(loaded);
  const [values, setValues] = useState(loaded);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Écran ouvert sur les dernières données connues : la relecture les remplace tant que rien n'a
  // été touché, jamais ensuite.
  if (loaded !== source) {
    setSource(loaded);
    if (!touched) setValues(loaded);
  }

  /** État à envoyer, texte écrit pas encore envoyé, dernier portable valable. */
  const waiting = useRef<SecretarySettings | null>(null);
  const written = useRef<SecretarySettings | null>(null);
  const phone = useRef(loaded.urgentPhone);
  const running = useRef(false);
  const phoneRefused = useRef(false);
  /** Écran quitté : le résultat se dit dans le message du bas, visible partout. */
  const left = useRef(false);

  async function run() {
    if (running.current) return;
    running.current = true;
    setSaving(true);
    let failure: string | null = null;
    while (waiting.current) {
      const next: SecretarySettings = waiting.current;
      waiting.current = null;
      failure = await save(next);
      // Un état plus récent attend déjà : c'est lui qui compte.
      if (failure && !waiting.current) {
        waiting.current = next;
        break;
      }
    }
    running.current = false;
    setSaving(false);
    setError(failure);
    if (failure) {
      if (left.current) toast.error(`${tq.notSaved}. ${failure}`);
      else haptic.error();
    } else if (phoneRefused.current) toast.error(t.urgentPhoneInvalid);
    else toast.success(tq.saved);
  }

  function push(next: SecretarySettings) {
    written.current = null;
    // Un numéro mal écrit se signale, sans retenir les autres réglages.
    phoneRefused.current = !validPhone(next.urgentPhone);
    if (!phoneRefused.current) phone.current = next.urgentPhone;
    waiting.current = { ...next, urgentPhone: phone.current };
    void run();
  }

  const change: Change = (patch, isWritten = false) => {
    const next = { ...values, ...patch };
    setTouched(true);
    setValues(next);
    if (isWritten) written.current = next;
    else push(next);
  };

  // Écran quitté le clavier encore ouvert : le champ n'a pas prévenu, son texte part quand même.
  const leave = useRef(() => {});
  useEffect(() => {
    leave.current = () => {
      if (written.current) push(written.current);
    };
  });
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      leave.current();
    };
  }, []);

  return {
    values,
    change,
    commit: () => {
      if (written.current) push(written.current);
    },
    error,
    saving,
    retry: () => void run(),
  };
}

/** Un interrupteur de la secrétaire : ce qu'elle fait, et comment. */
function Toggle({
  name,
  value,
  onChange,
  first = false,
}: {
  name: string;
  value: boolean;
  onChange: (value: boolean) => void;
  first?: boolean;
}) {
  const title = t.toggles[name]?.title ?? "";
  return (
    <View style={[styles.toggle, !first && styles.separated]}>
      <View style={styles.grow}>
        <Text style={styles.label}>{title}</Text>
        <Text style={styles.text}>{t.toggles[name]?.text}</Text>
      </View>
      <ToolSwitch label={title} value={value} onChange={onChange} tone="primary" />
    </View>
  );
}

function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      role="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

/** « En ce moment » : la consigne du jour, avec sa date de fin. */
function NoticeField({
  notice,
  today,
  over,
  onSaved,
}: {
  notice: { text: string | null; until: string | null };
  today: string;
  over: boolean;
  onSaved: () => Promise<void>;
}) {
  const [text, setText] = useState(notice.text ?? "");
  const [end, setEnd] = useState(notice.until ?? "");
  const [saved, setSaved] = useState({ text: notice.text ?? "", end: notice.until ?? "", over });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const written = text.trim() !== "" || saved.text !== "";
  const dirty = text.trim() !== saved.text || (text.trim() !== "" && end !== saved.end);

  // Écran quitté sans toucher « Enregistrer » : la consigne écrite part quand même.
  const left = useRef(false);
  const leave = useRef(() => {});
  useEffect(() => {
    leave.current = () => {
      if (dirty && !busy) void save(text.trim(), end);
    };
  });
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      leave.current();
    };
  }, []);

  async function save(nextText: string, nextEnd: string) {
    setBusy(true);
    setError(null);
    const failure = await saveSecretaryNotice(nextText, nextText ? nextEnd : "");
    setBusy(false);
    if (failure) {
      if (left.current) toast.error(`${tq.notSaved}. ${failure}`);
      return setError(failure);
    }
    setText(nextText);
    setEnd(nextText ? nextEnd : "");
    setSaved({ text: nextText, end: nextText ? nextEnd : "", over: false });
    toast.success(tq.saved);
    void onSaved();
  }

  return (
    <View style={styles.inset}>
      <ToolField
        label={tq.nowTitle}
        value={text}
        onChangeText={setText}
        multiline
        numberOfLines={2}
        maxLength={300}
        placeholder={tq.nowPlaceholder}
        hint={saved.over && saved.end ? tq.nowOver(formatDay(saved.end)) : tq.nowText}
      />
      {/* Date et bouton une fois la consigne commencée : le champ vide reste seul. */}
      {!written ? null : end ? (
        <View style={styles.block}>
          <DateField
            label={tq.nowUntil}
            // Une date passée se remplace : le calendrier part d'aujourd'hui.
            date={end}
            minDate={end < today ? end : today}
            onDate={setEnd}
          />
          <TextButton label={tq.nowNoDate} onPress={() => setEnd("")} />
        </View>
      ) : (
        <TextButton label={tq.nowPick} onPress={() => setEnd(today)} />
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {written ? (
        <View style={styles.actions}>
          <FicheButton
            label={tq.nowSave}
            variant="dark"
            grow
            loading={busy}
            disabled={!dirty}
            onPress={() => void save(text.trim(), end)}
          />
          {saved.text ? (
            <FicheButton
              label={tq.nowClear}
              variant="secondary"
              grow="fit"
              disabled={busy}
              onPress={() => void save("", "")}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Choix de l'assistant (F-273 ; une seule personne, F-459) : quatre voix, chacune avec son extrait à
 * écouter, lu depuis le site.
 */
export function VoicePicker({
  value,
  onChange,
}: {
  value: SecretaryVoiceKey;
  onChange: (key: SecretaryVoiceKey) => void;
}): ReactNode {
  const tv = t.voice;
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
    <View style={styles.voices} role="radiogroup" aria-label={tv.legend}>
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
                if (selected) return;
                haptic.select();
                onChange(voice.key);
              }}
              style={styles.voiceChoice}
            >
              <VoiceAvatar voice={voice} size={44} />
              <View style={styles.grow}>
                <Text style={styles.voiceName}>{voice.name}</Text>
                <Text style={styles.text}>{voice.tone}</Text>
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
      <Text style={styles.text}>{tv.same}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing(2) },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  text: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  warning: { color: colors.warning },
  separated: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing(4) },
  toggle: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  hours: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  inset: {
    gap: spacing(4),
    padding: spacing(3.5),
    borderRadius: 18,
    backgroundColor: colors.background,
  },
  link: { alignSelf: "flex-start" },
  linkText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  actions: { flexDirection: "row", gap: spacing(2) },
  ideas: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  idea: {
    minHeight: 40,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  ideaOn: { borderColor: colors.primary, backgroundColor: colors["primary-softer"] },
  ideaText: {
    flexShrink: 1,
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.foreground,
  },
  pressed: { opacity: 0.6 },
  voices: { gap: spacing(2) },
  voice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    padding: 9,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  voiceSelected: { borderColor: colors.primary },
  voiceChoice: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
  },
  voiceName: { fontFamily: font.semibold, fontSize: 15.5, color: colors.foreground },
  listen: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    minWidth: 104,
    paddingHorizontal: spacing(3.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  listenText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
});
