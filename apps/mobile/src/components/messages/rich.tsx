import {
  MAX_CONVERSATION_SLOTS,
  MAX_MESSAGE_FILES,
  TEMPLATE_BODY_MAX,
  TEMPLATE_TITLE_MAX,
  VOICE_MAX_SECONDS,
  formatVoiceDuration,
  uploadBatch,
  voiceDuration,
  type MessageTemplate,
  type UploadResult,
} from "@menao/core";
import {
  RecordingPresets,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import {
  CalendarDays,
  Camera,
  Check,
  FileText,
  Lock,
  MapPin,
  Mic,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import {
  chooseSlot,
  proposeSlots,
  requestPhotos,
  saveMessageTemplates,
  slotLabel,
  type ConversationMessage,
  type ConversationTools,
} from "@/lib/messages";
import { choosePhotoSource, pickPhotos, uploadPhoto, type PickedPhoto } from "@/lib/photos";
import { loadAppointmentAgenda } from "@/lib/pro-agenda";
import { offerMicrophoneSettings } from "@/lib/use-dictation";
import { Button, Notice, TextField } from "@/ui";
import { useInk } from "@/ui/ink";
import { theme } from "@/ui/theme";

const t = fr.messages;
const { colors, font, radius, spacing } = theme;

/** Mono, 64 kbit/s : 2 minutes tiennent dans 1 Mo (5 Mo au plus côté serveur). */
const VOICE_OPTIONS = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 };

/** Lecteur d'un vocal (F-331) : bouton lecture, avancement et durée. */
export function VoiceMessage({ message: m }: { message: ConversationMessage }) {
  const player = useAudioPlayer(m.url ? { uri: m.url } : null);
  const status = useAudioPlayerStatus(player);
  const total = m.durationSeconds ?? Math.round(status.duration);
  const progress = status.duration > 0 ? status.currentTime / status.duration : 0;
  useEffect(() => {
    if (status.didJustFinish) void player.seekTo(0);
  }, [status.didJustFinish, player]);
  async function toggle() {
    if (status.playing) return player.pause();
    await setAudioModeAsync({ playsInSilentMode: true });
    player.play();
  }
  const ink = useInk();
  return (
    <View
      style={[
        styles.voice,
        m.mine ? [styles.voiceMine, { backgroundColor: ink }] : styles.voiceTheirs,
      ]}
    >
      <Pressable
        role="button"
        aria-label={status.playing ? t.voice.pause : t.voice.play}
        disabled={!m.url}
        onPress={() => void toggle()}
        style={[styles.play, { backgroundColor: m.mine ? colors.surface : ink }]}
      >
        {status.playing ? (
          <Pause size={16} color={m.mine ? ink : colors.surface} />
        ) : (
          <Play size={16} color={m.mine ? ink : colors.surface} />
        )}
      </Pressable>
      <View style={[styles.track, { backgroundColor: m.mine ? "#ffffff44" : colors.border }]}>
        <View
          style={[
            styles.trackFill,
            { width: `${progress * 100}%`, backgroundColor: m.mine ? colors.surface : ink },
          ]}
        />
      </View>
      <Text style={[styles.voiceTime, { color: m.mine ? colors.surface : colors.foreground }]}>
        {formatVoiceDuration(total)}
      </Text>
    </View>
  );
}

/** Note interne : fond jaune et cadenas, vue par l'entreprise seulement. */
export function NoteBubble({ message: m }: { message: ConversationMessage }) {
  return (
    <View style={styles.note}>
      <View style={styles.noteHead}>
        <Lock size={13} color={colors.foreground} />
        <Text style={styles.noteLabel}>{t.note.label(m.mine ? null : (m.author ?? null))}</Text>
      </View>
      <Text selectable style={styles.noteText}>
        {m.body}
      </Text>
      <Text style={styles.noteMeta}>
        {t.note.teamOnly} · {m.time}
      </Text>
    </View>
  );
}

/** Créneaux proposés : le client en choisit un d'un toucher ; l'entreprise voit l'attente. */
export function SlotsCard({
  message: m,
  forClient,
  locked = false,
  onChange,
  onSend,
}: {
  message: ConversationMessage;
  forClient: boolean;
  /** Écriture fermée (chantier fermé, blocage F-344) : la carte se lit, sans réponse possible. */
  locked?: boolean;
  onChange: () => void;
  onSend: (body: string) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const slots = m.slots ?? [];
  const state = m.slotState ?? "ouvert";
  async function choose(iso: string) {
    setBusy(iso);
    setError(null);
    const failed = await chooseSlot(m.id, iso);
    setBusy(null);
    if (failed) {
      haptic.error();
      return setError(failed);
    }
    haptic.success();
    onChange();
  }
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <CalendarDays size={15} color={colors["primary-strong"]} />
        <Text style={styles.cardTitle}>{t.slots.cardTitle}</Text>
      </View>
      {m.body ? <Text style={styles.cardText}>{m.body}</Text> : null}
      {state === "choisi" && m.chosenSlot ? (
        <View style={styles.chosen}>
          <Check size={16} color={colors.success} />
          <Text style={styles.chosenText}>{t.slots.chosen(m.chosenSlot)}</Text>
        </View>
      ) : state === "ouvert" && forClient && !locked ? (
        <>
          <Text style={styles.cardStrong}>{t.slots.cardHintClient}</Text>
          {slots.map((s, i) => (
            <Button
              key={s.iso}
              label={s.label}
              variant={i === 0 ? "primary" : "secondary"}
              loading={busy === s.iso}
              disabled={busy !== null}
              onPress={() => void choose(s.iso)}
            />
          ))}
          <Button
            label={t.slots.noneFits}
            variant="ghost"
            disabled={busy !== null}
            onPress={() => onSend(t.slots.noneFitsText)}
          />
        </>
      ) : (
        <>
          {slots.map((s) => (
            <Text key={s.iso} style={[styles.slotLine, state !== "ouvert" && styles.slotLineDone]}>
              {s.label}
            </Text>
          ))}
          {state === "ouvert" && locked ? null : (
            <Text style={styles.cardMeta}>
              {state === "remplace"
                ? t.slots.replaced
                : state === "expire"
                  ? t.slots.expired
                  : t.slots.cardHintArtisan}
            </Text>
          )}
        </>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </View>
  );
}

/** Ce qui n'est pas passé dans un envoi de photos, en une phrase ; null si tout est parti. */
export function uploadProblem(
  { left, refused, stopped, last }: UploadResult<PickedPhoto>,
  leftText: (n: number) => string,
): string | null {
  const known = (status: string | null) =>
    status ? t.attachErrors[status as keyof typeof t.attachErrors] : undefined;
  const lines = [
    ...(stopped ? [known(stopped) ?? t.attachErrors.failed] : []),
    ...(refused > 0
      ? [
          refused === 1 && left.length === 0
            ? (known(last) ?? t.attachRefused(1))
            : t.attachRefused(refused),
        ]
      : []),
    ...(left.length > 0 ? [leftText(left.length)] : []),
  ];
  return lines.length > 0 ? lines.join(" ") : null;
}

/** Demande de photos : le client répond d'un toucher (une ou plusieurs photos). */
export function PhotosRequestCard({
  message: m,
  chantierId,
  forClient,
  locked = false,
  onChange,
}: {
  message: ConversationMessage;
  chantierId: string;
  forClient: boolean;
  locked?: boolean;
  onChange: () => void;
}) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Photos qui ne sont pas passées (F-491) : elles repartent d'un toucher.
  const [left, setLeft] = useState<PickedPhoto[]>([]);
  const busy = progress !== null;
  async function reply() {
    const source = await choosePhotoSource(t.photos.reply);
    if (!source) return;
    const picked = await pickPhotos(source, MAX_MESSAGE_FILES);
    if ("error" in picked) return setError(picked.error);
    if (picked.photos.length > 0) await send([...left, ...picked.photos]);
  }
  async function send(photos: PickedPhoto[]) {
    setError(null);
    setLeft([]);
    const result = await uploadBatch(
      photos,
      (photo) => uploadPhoto({ purpose: "message_attachment", chantierId }, photo),
      (done, total) => setProgress({ done, total }),
    );
    setProgress(null);
    setLeft(result.left);
    setError(uploadProblem(result, t.photosLeft));
    if (result.added > 0) onChange();
  }
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Camera size={15} color={colors["primary-strong"]} />
        <Text style={styles.cardTitle}>{t.photos.cardTitle}</Text>
      </View>
      <Text style={styles.cardText}>{m.body}</Text>
      {forClient && !locked ? (
        <Button
          label={progress ? t.uploadingMany(progress.done, progress.total) : t.photos.reply}
          icon={Camera}
          loading={busy}
          onPress={() => void reply()}
        />
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {left.length > 0 ? (
        <Button
          label={t.attachRetry(left.length)}
          variant="secondary"
          onPress={() => void send(left)}
        />
      ) : null}
    </View>
  );
}

/**
 * Vocal (F-331) : un toucher sur le micro lance l'enregistrement (m4a), « Arrêter et envoyer »
 * l'envoie, la croix l'annule ; arrêt automatique à 2 minutes.
 */
export function useVoiceRecorder(onRecorded: (uri: string, seconds: number) => Promise<void>) {
  const recorder = useAudioRecorder(VOICE_OPTIONS);
  const state = useAudioRecorderState(recorder, 250);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stopping = useRef(false);

  async function start() {
    setError(null);
    const { canAskAgain } = await getRecordingPermissionsAsync();
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      if (!canAskAgain) offerMicrophoneSettings();
      return setError(t.voice.denied);
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    stopping.current = false;
    haptic.tap();
    setActive(true);
  }

  async function stop(cancel: boolean) {
    if (stopping.current) return;
    stopping.current = true;
    const seconds = recorder.currentTime || state.durationMillis / 1000;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    setActive(false);
    const uri = recorder.uri;
    const duration = voiceDuration(seconds);
    if (cancel || !uri || duration === null) return;
    await onRecorded(uri, duration);
  }

  const elapsed = state.durationMillis / 1000;
  useEffect(() => {
    if (active && elapsed >= VOICE_MAX_SECONDS) void stop(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- arrêt à 2 minutes seulement
  }, [active, elapsed]);

  return { active, elapsed, error, start, stop };
}

/** Barre d'enregistrement : annuler, minuteur, envoyer. */
export function RecordingBar({
  elapsed,
  sending,
  onCancel,
  onSend,
}: {
  elapsed: number;
  sending: boolean;
  onCancel: () => void;
  onSend: () => void;
}) {
  return (
    <View style={styles.recording}>
      <Pressable
        role="button"
        aria-label={t.voice.cancel}
        disabled={sending}
        onPress={onCancel}
        style={styles.round}
      >
        <X size={20} color={colors["muted-foreground"]} />
      </Pressable>
      <View role="status" style={styles.recordingInfo}>
        {!sending ? <View style={styles.dot} /> : null}
        <Text style={styles.recordingTime}>{formatVoiceDuration(elapsed)}</Text>
        <Text style={styles.recordingHint} numberOfLines={1}>
          {sending ? t.voice.sending : `${t.voice.recording} · ${t.voice.max}`}
        </Text>
      </View>
      <Pressable
        role="button"
        aria-label={t.voice.stop}
        disabled={sending}
        onPress={onSend}
        style={[styles.round, styles.roundPrimary]}
      >
        {sending ? (
          <ActivityIndicator color={colors["primary-foreground"]} />
        ) : (
          <Send size={18} color={colors["primary-foreground"]} />
        )}
      </Pressable>
    </View>
  );
}

/** Bouton micro de la barre d'écriture. */
export function MicButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      role="button"
      aria-label={t.voice.record}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.round,
        styles.roundPrimary,
        (pressed || disabled) && styles.pressed,
      ]}
    >
      <Mic size={20} color={colors["primary-foreground"]} />
    </Pressable>
  );
}

export type Sheet = "actions" | "templates" | "manage" | "slots" | "photos" | null;

function Tile({
  icon: Icon,
  label,
  onPress,
  warm = false,
}: {
  icon: typeof Plus;
  label: string;
  onPress: () => void;
  warm?: boolean;
}) {
  return (
    <Pressable
      role="button"
      onPress={onPress}
      style={({ pressed }) => [styles.tile, warm && styles.tileWarm, pressed && styles.pressed]}
    >
      <Icon size={24} color={warm ? colors.foreground : colors["primary-strong"]} />
      <Text style={styles.tileText}>{label}</Text>
    </Pressable>
  );
}

/** « Ajouter au fil » : rendez-vous, photos, devis, pièce jointe, adresse, note interne. */
export function ActionsSheet({
  visible,
  tools,
  onClose,
  onPick,
  onAttach,
  onAddress,
  onNote,
  onQuote,
}: {
  visible: boolean;
  tools: ConversationTools;
  onClose: () => void;
  onPick: (sheet: Sheet) => void;
  onAttach: () => void;
  onAddress: () => void;
  onNote: () => void;
  onQuote: () => void;
}) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t.actions.title}
      closeLabel={t.actions.close}
    >
      <View style={styles.tiles}>
        {tools.canProposeSlots ? (
          <Tile icon={CalendarDays} label={t.actions.slots} onPress={() => onPick("slots")} />
        ) : null}
        <Tile icon={Camera} label={t.actions.photos} onPress={() => onPick("photos")} />
        <Tile icon={FileText} label={t.actions.quote} onPress={onQuote} />
        <Tile icon={Plus} label={t.actions.attach} onPress={onAttach} />
        {tools.address ? (
          <Tile icon={MapPin} label={t.actions.address} onPress={onAddress} />
        ) : null}
        <Tile icon={Lock} label={t.actions.note} onPress={onNote} warm />
      </View>
    </BottomSheet>
  );
}

/** Créneaux libres de l'agenda à cocher (3 au plus), puis envoi dans le fil. */
export function SlotsSheet({
  visible,
  chantierId,
  onClose,
  onDone,
}: {
  visible: boolean;
  chantierId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    let live = true;
    void loadAppointmentAgenda({ excludeChantierId: chantierId }).then((agenda) => {
      if (!live) return;
      const list = (agenda?.suggestions ?? []).slice(0, 4);
      setSuggestions(list);
      setPicked(list.slice(0, 2));
    });
    return () => {
      live = false;
    };
  }, [visible, chantierId]);
  const toggle = (iso: string) =>
    setPicked((list) =>
      list.includes(iso)
        ? list.filter((s) => s !== iso)
        : list.length < MAX_CONVERSATION_SLOTS
          ? [...list, iso].sort()
          : list,
    );
  async function send() {
    setBusy(true);
    setError(null);
    const failed = await proposeSlots(chantierId, picked);
    setBusy(false);
    if (failed) return setError(failed);
    haptic.success();
    onDone();
  }
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t.slots.title}
      closeLabel={t.actions.close}
    >
      <View style={styles.sheetBody}>
        <Text style={styles.cardMeta}>{t.slots.hint}</Text>
        {suggestions === null ? (
          <Text style={styles.cardMeta}>{t.slots.loading}</Text>
        ) : suggestions.length === 0 ? (
          <Text style={styles.cardMeta}>{t.slots.none}</Text>
        ) : (
          suggestions.map((iso) => {
            const on = picked.includes(iso);
            return (
              <Pressable
                key={iso}
                role="checkbox"
                aria-checked={on}
                onPress={() => toggle(iso)}
                style={[styles.slotChoice, on && styles.slotChoiceOn]}
              >
                <Text style={[styles.slotChoiceText, on && styles.slotChoiceTextOn]}>
                  {slotLabel(iso)}
                </Text>
                {on ? <Check size={18} color={colors["primary-strong"]} /> : null}
              </Pressable>
            );
          })
        )}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          label={t.slots.send(picked.length)}
          loading={busy}
          disabled={picked.length === 0}
          onPress={() => void send()}
        />
      </View>
    </BottomSheet>
  );
}

/** Demande de photos : texte proposé, modifiable. */
export function PhotosSheet({
  visible,
  chantierId,
  onClose,
  onDone,
}: {
  visible: boolean;
  chantierId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [body, setBody] = useState<string>(t.photos.default);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send() {
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    setError(null);
    const failed = await requestPhotos(chantierId, text);
    setBusy(false);
    if (failed) return setError(failed);
    haptic.success();
    onDone();
  }
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t.photos.title}
      closeLabel={t.actions.close}
    >
      <View style={styles.sheetBody}>
        <TextField
          label={t.photos.label}
          value={body}
          onChangeText={setBody}
          maxLength={500}
          multiline
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          label={t.photos.send}
          loading={busy}
          disabled={!body.trim()}
          onPress={() => void send()}
        />
      </View>
    </BottomSheet>
  );
}

/** Réponses toutes faites : un toucher envoie, le crayon met le texte dans le champ. */
export function TemplatesSheet({
  visible,
  templates,
  fill,
  canManage,
  onClose,
  onSend,
  onEdit,
  onManage,
}: {
  visible: boolean;
  templates: MessageTemplate[];
  fill: (body: string) => string;
  canManage: boolean;
  onClose: () => void;
  onSend: (body: string) => void;
  onEdit: (body: string) => void;
  onManage: () => void;
}) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t.templates.title}
      closeLabel={t.actions.close}
    >
      <ScrollView style={styles.scroll} contentContainerStyle={styles.sheetBody}>
        {canManage ? (
          <Pressable role="button" onPress={onManage} hitSlop={8} style={styles.manage}>
            <Text style={styles.manageText}>{t.templates.manage}</Text>
          </Pressable>
        ) : null}
        <View style={styles.list}>
          {templates.map((tpl, i) => (
            <View key={`${tpl.title}-${i}`} style={[styles.listRow, i > 0 && styles.listRowBorder]}>
              <Pressable
                role="button"
                onPress={() => onSend(fill(tpl.body))}
                style={({ pressed }) => [styles.listMain, pressed && styles.pressed]}
              >
                <Text style={styles.listTitle}>{tpl.title}</Text>
                <Text style={styles.listText}>{fill(tpl.body)}</Text>
              </Pressable>
              <Pressable
                role="button"
                aria-label={t.templates.edit(tpl.title)}
                onPress={() => onEdit(fill(tpl.body))}
                hitSlop={6}
                style={styles.edit}
              >
                <Pencil size={16} color={colors["muted-foreground"]} />
              </Pressable>
            </View>
          ))}
        </View>
        <Text style={[styles.cardMeta, styles.center]}>{t.templates.hint}</Text>
      </ScrollView>
    </BottomSheet>
  );
}

/** Gestion des réponses (le patron) : titre et texte, ajout, suppression, enregistrement. */
export function TemplatesManagerSheet({
  visible,
  templates,
  onClose,
  onSaved,
}: {
  visible: boolean;
  templates: MessageTemplate[];
  onClose: () => void;
  onSaved: (templates: MessageTemplate[]) => void;
}) {
  const [items, setItems] = useState<MessageTemplate[]>(templates);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = (i: number, patch: Partial<MessageTemplate>) =>
    setItems((list) => list.map((item, j) => (j === i ? { ...item, ...patch } : item)));
  const valid = items.every((i) => i.title.trim() && i.body.trim());
  async function save() {
    const clean = items.map((i) => ({ title: i.title.trim(), body: i.body.trim() }));
    setBusy(true);
    setError(null);
    const failed = await saveMessageTemplates(clean);
    setBusy(false);
    if (failed) return setError(failed);
    haptic.success();
    onSaved(clean);
  }
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t.templates.manageTitle}
      closeLabel={t.actions.close}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.sheetBody}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.cardMeta}>{t.templates.manageHint}</Text>
        {items.map((item, i) => (
          <View key={i} style={styles.manageItem}>
            <View style={styles.manageRow}>
              <View style={styles.flex}>
                <TextField
                  label={t.templates.itemTitle}
                  value={item.title}
                  maxLength={TEMPLATE_TITLE_MAX}
                  onChangeText={(title) => update(i, { title })}
                />
              </View>
              <Pressable
                role="button"
                aria-label={t.templates.remove(item.title || t.templates.itemTitle)}
                onPress={() => setItems((list) => list.filter((_, j) => j !== i))}
                hitSlop={6}
                style={styles.edit}
              >
                <Trash2 size={18} color={colors.danger} />
              </Pressable>
            </View>
            <TextField
              label={t.templates.itemBody}
              value={item.body}
              maxLength={TEMPLATE_BODY_MAX}
              multiline
              onChangeText={(body) => update(i, { body })}
            />
          </View>
        ))}
        {items.length < 20 ? (
          <Button
            label={t.templates.add}
            variant="secondary"
            icon={Plus}
            onPress={() => setItems((list) => [...list, { title: "", body: "" }])}
          />
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          label={t.templates.save}
          loading={busy}
          disabled={!valid}
          onPress={() => void save()}
        />
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  center: { textAlign: "center" },
  voice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    width: 240,
    borderRadius: 18,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2.5),
  },
  voiceMine: { borderBottomRightRadius: 6 },
  voiceTheirs: {
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  play: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  track: { flex: 1, height: 5, borderRadius: 3, overflow: "hidden" },
  trackFill: { height: 5, borderRadius: 3 },
  voiceTime: { fontFamily: font.semibold, fontSize: 12, fontVariant: ["tabular-nums"] },
  note: {
    alignSelf: "stretch",
    gap: spacing(1),
    borderRadius: radius.card,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.warning,
    backgroundColor: colors["warning-soft"],
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
  },
  noteHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  noteLabel: {
    fontFamily: font.bold,
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: colors.foreground,
  },
  noteText: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
  noteMeta: { fontFamily: font.regular, fontSize: 11, color: colors["muted-foreground"] },
  card: {
    width: 290,
    gap: spacing(2.5),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(4),
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  cardTitle: {
    fontFamily: font.bold,
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: colors["primary-strong"],
  },
  cardText: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
  cardStrong: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  cardMeta: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  chosen: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    borderRadius: radius.input,
    backgroundColor: colors["success-soft"],
    padding: spacing(3),
  },
  chosenText: { flex: 1, fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  slotLine: {
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2),
    fontFamily: font.semibold,
    fontSize: 14,
    color: colors.foreground,
  },
  slotLineDone: {
    fontFamily: font.regular,
    color: colors["muted-foreground"],
    textDecorationLine: "line-through",
  },
  recording: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  recordingInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: theme.touchTarget,
    borderRadius: 22,
    backgroundColor: colors.background,
    paddingHorizontal: spacing(4),
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  recordingTime: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  recordingHint: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 13,
    color: colors["muted-foreground"],
  },
  round: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  roundPrimary: { borderWidth: 0, backgroundColor: colors.primary },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2), paddingTop: spacing(2) },
  tile: {
    width: "31.5%",
    minHeight: 92,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(2),
  },
  tileWarm: { borderColor: colors.warning, backgroundColor: colors["warning-soft"] },
  tileText: {
    fontFamily: font.semibold,
    fontSize: 13,
    textAlign: "center",
    color: colors.foreground,
  },
  sheetBody: { gap: spacing(3), paddingTop: spacing(2) },
  scroll: { maxHeight: 520 },
  slotChoice: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: theme.touchTarget,
    borderRadius: radius.input,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(4),
  },
  slotChoiceOn: { borderColor: colors.primary, backgroundColor: colors["primary-soft"] },
  slotChoiceText: { fontFamily: font.regular, fontSize: 15, color: colors["muted-foreground"] },
  slotChoiceTextOn: { fontFamily: font.semibold, color: colors.foreground },
  manage: { alignSelf: "flex-end" },
  manageText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  list: {
    overflow: "hidden",
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  listRow: { flexDirection: "row", alignItems: "center", paddingRight: spacing(1) },
  listRowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  listMain: { flex: 1, gap: 2, paddingHorizontal: spacing(4), paddingVertical: spacing(3) },
  listTitle: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  listText: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  edit: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  manageItem: {
    gap: spacing(1),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3),
  },
  manageRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing(1) },
});
