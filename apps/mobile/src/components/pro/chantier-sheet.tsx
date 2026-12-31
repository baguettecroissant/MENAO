import {
  ARTISAN_STAGES,
  CHANTIER_MESSAGE_MAX_LENGTH,
  agentRouteUrl,
  artisanStageIndex,
  type ChantierStatus,
  type JournalDay,
} from "@menao/core";
import { chantierMessageSchema, type ArtisanChantierDetail } from "@menao/validation";
import { router } from "expo-router";
import {
  AudioLines,
  Camera,
  MessageCircle,
  Mic,
  Navigation,
  Phone,
  type LucideIcon,
} from "lucide-react-native";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { z } from "zod";
import { LevelBars } from "@/components/dictation-button";
import { JournalTimeline } from "@/components/journal-timeline";
import { FicheButton, capitalize } from "@/components/pro/fiche-kit";
import { SheetCard } from "@/components/pro/sheet-kit";
import { fr } from "@/i18n/fr";
import { addressLine, keepTogether } from "@/lib/format";
import { useDraft } from "@/lib/drafts";
import { haptic } from "@/lib/haptics";
import { addChantierMessage } from "@/lib/pro-chantiers";
import { callRequestClient } from "@/lib/pro-requests";
import { useDictation } from "@/lib/use-dictation";
import { Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proSheet;
const tf = fr.proFollowUp;
const { colors, font, spacing } = theme;

/**
 * Briques de la fiche d'un chantier (F-455, ADR 0616), les mêmes que sur le site au téléphone :
 * tête et gros boutons, bloc bleu des étapes et de la prochaine action, champ des nouvelles et fil
 * du suivi.
 */

/** Nom du client : carnet (particulier ou société), sinon prénom et nom. */
export const clientNameOf = (c: ArtisanChantierDetail) =>
  c.carnet?.display_name ||
  [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") ||
  capitalize(tf.yourClientFallback);

/** « 12 allée des Exemples, Nice », sinon le code postal et la ville. */
export const placeOf = (c: ArtisanChantierDetail) =>
  c.adresse
    ? addressLine(c.adresse, c.ville_nom)
    : [c.code_postal, c.ville_nom].filter(Boolean).join(" ");

/** Un gros bouton de la tête : icône dans un carré blanc, mot dessous. */
function Tile({
  icon: Icon,
  label,
  spoken = label,
  badge = 0,
  busy = false,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  spoken?: string;
  badge?: number;
  busy?: boolean;
  onPress: () => void;
}) {
  return (
    <Tappable
      role="button"
      aria-label={spoken}
      aria-busy={busy}
      disabled={busy}
      onPress={onPress}
      scaleTo={0.95}
      style={styles.tile}
    >
      <View style={styles.tileIcon}>
        {busy ? (
          <ActivityIndicator color={colors.ink} />
        ) : (
          <Icon size={25} color={colors.ink} strokeWidth={1.9} />
        )}
        {badge > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 9 ? "9+" : badge}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.tileText} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </Tappable>
  );
}

/**
 * Tête de la fiche : titre, client et ville, puis les quatre gestes du terrain : appeler (essai de
 * contact compté pour une demande MENAO), écrire (F-40, avec ses non-lus), itinéraire, photo.
 */
export function ChantierTop({
  c,
  chips,
  unread = 0,
  photo = null,
}: {
  c: ArtisanChantierDetail;
  chips?: ReactNode;
  unread?: number;
  /** Photo du suivi ou de la visite ; null quand le chantier n'en reçoit pas. */
  photo?: { busy: boolean; onPress: () => void } | null;
}) {
  // Client du carnet (ADR 0480) : ni messagerie ni demande MENAO.
  const mine = c.origin === "client";
  const phone = c.client.phone;
  const town = [c.code_postal, c.ville_nom].filter(Boolean).join(" ");
  const where = c.adresse ? addressLine(c.adresse, town, " ") : town;
  return (
    <View style={styles.top}>
      <View style={styles.head}>
        {chips ? <View style={styles.chips}>{chips}</View> : null}
        <Text role="heading" aria-level={1} style={styles.title}>
          {keepTogether(c.chantier.title)}
        </Text>
        <Text style={styles.meta}>
          {[clientNameOf(c), c.ville_nom ?? placeOf(c)].filter(Boolean).join(" · ")}
        </Text>
      </View>
      <View style={styles.tiles}>
        {phone ? (
          <Tile
            icon={Phone}
            label={t.tiles.call}
            onPress={() =>
              mine ? void Linking.openURL(`tel:${phone}`) : callRequestClient(c.id, phone)
            }
          />
        ) : null}
        {mine ? null : (
          <Tile
            icon={MessageCircle}
            label={t.tiles.message}
            spoken={
              unread > 0 ? fr.proLiveChantiers.messageUnread(unread) : fr.proLiveChantiers.message
            }
            badge={unread}
            onPress={() => router.push(`/conversation/${c.chantier.id}`)}
          />
        )}
        {where ? (
          <Tile
            icon={Navigation}
            label={t.tiles.route}
            onPress={() =>
              void Linking.openURL(
                agentRouteUrl(where, Platform.OS === "ios" ? "apple" : "google"),
              ).catch(() => toast.error(fr.errors.generic))
            }
          />
        ) : null}
        {photo ? (
          <Tile icon={Camera} label={t.tiles.photo} busy={photo.busy} onPress={photo.onPress} />
        ) : null}
      </View>
    </View>
  );
}

/** Ce qu'il faut faire maintenant : une phrase, et le bouton qui le fait. */
export type NextStep = { title: string; text?: string | null; action?: ReactNode };

/**
 * Bloc bleu en tête d'une fiche : où en est le chantier (six étapes, artisanStage de @menao/core)
 * et la prochaine action. `children` : un formulaire court ou un détail, sous la phrase.
 */
export function StageBlock({
  status,
  workDay = null,
  step,
  children,
}: {
  status: ChantierStatus;
  /** Jour de travaux en cours (workDayRank, @menao/core). */
  workDay?: { index: number; count: number } | null;
  step: NextStep | null;
  children?: ReactNode;
}) {
  const index = artisanStageIndex(status);
  if (index === null && !step) return null;
  return (
    <View style={styles.block}>
      {index !== null ? <StageTrack index={index} status={status} workDay={workDay} /> : null}
      {step ? (
        <View style={styles.step}>
          <Text role="heading" aria-level={2} style={styles.stepTitle}>
            {step.title}
          </Text>
          {step.text ? <Text style={styles.stepText}>{step.text}</Text> : null}
        </View>
      ) : null}
      {children}
      {step?.action ? <View style={styles.stepAction}>{step.action}</View> : null}
    </View>
  );
}

/** Les six étapes : faites en bleu nuit, celle en cours en bleu, la suite pâle ; son nom dessous. */
function StageTrack({
  index,
  status,
  workDay,
}: {
  index: number;
  status: ChantierStatus;
  workDay: { index: number; count: number } | null;
}) {
  const p = fr.proLive;
  const over = status === "cloture";
  const stage = ARTISAN_STAGES[index]!;
  const name = p.stageNow[status] ?? p.stages[stage];
  return (
    <View
      accessible
      role="img"
      aria-label={[
        t.stageLine(name, index + 1, ARTISAN_STAGES.length),
        workDay ? fr.proLiveHome.workDayShort(workDay.index, workDay.count) : null,
      ]
        .filter(Boolean)
        .join(", ")}
      style={styles.track}
    >
      <View style={styles.bars}>
        {ARTISAN_STAGES.map((s, i) => (
          <View
            key={s}
            style={[
              styles.bar,
              (i < index || over) && styles.barDone,
              i === index && !over && styles.barNow,
            ]}
          />
        ))}
      </View>
      <View style={styles.trackLine}>
        <Text style={styles.trackName}>{t.stageLine(name, index + 1, ARTISAN_STAGES.length)}</Text>
        {workDay ? (
          <Text style={styles.trackAside}>
            {fr.proLiveHome.workDayShort(workDay.index, workDay.count)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Le geste discret d'une carte : « Modifier la date », « Ajouter à mon calendrier ». */
export function QuietAction({
  icon: Icon,
  label,
  onPress,
  tone = "ink",
}: {
  icon?: LucideIcon;
  label: string;
  onPress: () => void;
  tone?: "ink" | "danger";
}) {
  const color = tone === "danger" ? colors.danger : colors.ink;
  return (
    <Tappable role="button" onPress={onPress} scaleTo={0.97} style={styles.quiet}>
      {Icon ? <Icon size={18} color={color} /> : null}
      <Text style={[styles.quietText, { color }]}>{label}</Text>
    </Tappable>
  );
}

/**
 * « Donner des nouvelles » (F-454) : écrire ou dicter une nouvelle, ajouter des photos, sans rien
 * ouvrir. Une nouvelle dictée s'écrit dans le champ : l'artisan la relit, puis la publie.
 */
export function NewsComposer({
  chantierId,
  photo,
  onSent,
}: {
  chantierId: string;
  photo: { busy: boolean; onPress: () => void };
  onSent: () => void;
}) {
  // Brouillon gardé sur le téléphone (F-491), effacé une fois la nouvelle publiée.
  const [text, setText] = useDraft(`nouvelle.${chantierId}`);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const d = t.dictation;
  const { state, seconds, level, quiet, start, stop } = useDictation({
    onText: (said) =>
      setText((v) =>
        (v.trim() ? `${v.trim()} ${said}` : said).slice(0, CHANTIER_MESSAGE_MAX_LENGTH),
      ),
    onError: (kind) =>
      setError(kind ? (kind === "session" ? fr.search.errors.session : d[kind]) : null),
  });
  const listening = state === "listening";
  const idle = state === "idle";
  const ready = idle && text.trim().length > 0;

  async function submit() {
    const parsed = chantierMessageSchema.safeParse({ message: text });
    if (!parsed.success) {
      setError(z.flattenError(parsed.error).fieldErrors.message?.[0] ?? null);
      return;
    }
    setError(null);
    setPending(true);
    const failed = await addChantierMessage(chantierId, parsed.data.message);
    setPending(false);
    if (failed) return setError(failed);
    setText("");
    toast.success(tf.messageSent);
    onSent();
  }

  return (
    <View style={styles.composer}>
      <View style={styles.composerRow}>
        <View style={[styles.field, listening && styles.fieldOn]}>
          {idle ? (
            <TextInput
              value={text}
              onChangeText={(value) => {
                setText(value);
                setError(null);
              }}
              placeholder={t.newsPlaceholder}
              placeholderTextColor={colors["muted-foreground"]}
              accessibilityLabel={tf.messageLabel}
              maxLength={CHANTIER_MESSAGE_MAX_LENGTH}
              multiline
              textAlignVertical="center"
              style={styles.input}
            />
          ) : (
            <View aria-live="polite" style={styles.hearing}>
              {listening ? <LevelBars level={level} /> : null}
              <Text style={[styles.hearingText, listening && quiet && styles.hearingQuiet]}>
                {listening ? (quiet ? d.quiet : d.listening(seconds)) : d.transcribing}
              </Text>
            </View>
          )}
          <Tappable
            role="button"
            aria-label={listening ? d.stop : idle ? d.start : d.transcribing}
            aria-pressed={listening}
            aria-busy={state === "transcribing"}
            disabled={state === "transcribing"}
            onPress={() => {
              haptic.tap();
              void (listening ? stop() : start());
            }}
            scaleTo={0.94}
            style={[styles.mic, listening && styles.micOn]}
          >
            {state === "transcribing" ? (
              <ActivityIndicator color={colors.ink} />
            ) : listening ? (
              <AudioLines size={21} color={colors["primary-foreground"]} />
            ) : (
              <Mic size={21} color={colors.ink} />
            )}
          </Tappable>
        </View>
        <Tappable
          role="button"
          aria-label={tf.addPhoto}
          aria-busy={photo.busy}
          disabled={photo.busy}
          onPress={photo.onPress}
          scaleTo={0.94}
          style={styles.camera}
        >
          {photo.busy ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Camera size={22} color={colors.ink} />
          )}
        </Tappable>
      </View>
      {error ? (
        <Text role="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {ready ? (
        <FicheButton label={tf.messageSubmit} tall loading={pending} onPress={submit} />
      ) : null}
    </View>
  );
}

/** « Suivi du chantier » : le champ des nouvelles, puis le fil, le plus récent en tête. */
export function JournalCard({
  days,
  photoUrlByPath,
  authors,
  seen,
  intro,
  progress,
  composer,
}: {
  days: JournalDay[];
  photoUrlByPath: Readonly<Record<string, string>>;
  /** Auteur des entrées d'un collègue ou d'un membre de l'équipe (ADR 0243). */
  authors: Readonly<Record<string, string>>;
  /** « Élise voit ces nouvelles » tant que le fil est ouvert. */
  seen?: string | null;
  /** Phrase d'un fil encore vide : quand il s'ouvrira. */
  intro?: string | null;
  /** « Envoi des photos : 2 sur 5… » */
  progress: string | null;
  composer?: ReactNode;
}) {
  // Chantier fini sans nouvelle : rien à lire ni à écrire.
  if (days.length === 0 && !intro && !composer) return null;
  return (
    <SheetCard style={styles.journal}>
      <View style={styles.tight}>
        <Text role="heading" aria-level={2} style={styles.cardTitle}>
          {fr.chantier.journal.title}
        </Text>
        {seen ? <Text style={styles.small}>{seen}</Text> : null}
      </View>
      {composer}
      {progress ? (
        <Text role="status" style={styles.small}>
          {progress}
        </Text>
      ) : null}
      {days.length === 0 ? (
        intro ? (
          <Text style={styles.stepText}>{intro}</Text>
        ) : null
      ) : (
        <JournalTimeline
          days={days}
          photoUrlByPath={photoUrlByPath}
          authorOf={(day) => day.messages.map((m) => authors[m.id]).find(Boolean) ?? null}
          strongDay
        />
      )}
    </SheetCard>
  );
}

const styles = StyleSheet.create({
  top: { gap: spacing(5) },
  head: { gap: 3 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5), marginBottom: spacing(1.5) },
  title: {
    fontFamily: font.display,
    fontSize: 29,
    lineHeight: 33,
    letterSpacing: -1.1,
    color: colors.foreground,
  },
  meta: {
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors["muted-foreground"],
  },
  tiles: { flexDirection: "row", justifyContent: "space-around" },
  tile: { flex: 1, maxWidth: 96, alignItems: "center", gap: spacing(2) },
  tileIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
    alignItems: "center",
    justifyContent: "center",
  },
  tileText: { fontFamily: font.semibold, fontSize: 14, lineHeight: 18, color: colors.foreground },
  badge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 21,
    height: 21,
    borderRadius: 11,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  badgeText: { fontFamily: font.bold, fontSize: 12, color: colors["primary-foreground"] },
  block: {
    gap: spacing(4.5),
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(72, 105, 246, 0.14)",
    backgroundColor: colors["primary-soft"],
    boxShadow: theme.cardShadow,
  },
  track: { gap: spacing(2.5) },
  bars: { flexDirection: "row", gap: 6 },
  bar: { flex: 1, height: 7, borderRadius: 4, backgroundColor: "rgba(72, 105, 246, 0.16)" },
  barDone: { backgroundColor: colors.ink },
  barNow: { backgroundColor: colors.primary },
  trackLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: spacing(3),
  },
  trackName: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, color: colors.ink },
  trackAside: { fontFamily: font.regular, fontSize: 15, lineHeight: 20, color: colors.label },
  step: { gap: 4 },
  stepTitle: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.7,
    color: colors.foreground,
  },
  stepText: { fontFamily: font.regular, fontSize: 16, lineHeight: 22, color: colors.label },
  stepAction: { gap: spacing(2.5) },
  quiet: {
    alignSelf: "center",
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
  },
  quietText: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21 },
  composer: { gap: spacing(2.5) },
  composerRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing(2.5) },
  field: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.input,
    paddingRight: 4,
    paddingBottom: 4,
  },
  fieldOn: { borderColor: colors.primary },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 168,
    paddingLeft: 18,
    paddingRight: spacing(2),
    paddingTop: 12,
    paddingBottom: 8,
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors.foreground,
  },
  hearing: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingLeft: 18,
  },
  hearingText: {
    flexShrink: 1,
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors["primary-strong"],
  },
  hearingQuiet: { color: colors.warning },
  mic: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  micOn: { backgroundColor: colors.primary },
  camera: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  error: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.danger },
  journal: { gap: spacing(4) },
  tight: { gap: 2 },
  cardTitle: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  small: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
});
