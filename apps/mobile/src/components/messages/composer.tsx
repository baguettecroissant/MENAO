import {
  MAX_MESSAGE_FILES,
  MESSAGE_MAX_LENGTH,
  fillMessageTemplate,
  uploadBatch,
  type MessageTemplate,
} from "@menao/core";
import { conversationMessageSchema } from "@menao/validation";
import { FileText, Lock, Paperclip, Plus, Send, X, Zap } from "lucide-react-native";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { useDraft } from "@/lib/drafts";
import { haptic } from "@/lib/haptics";
import { sendInternalNote, sendMessage, uploadVoice, type ConversationTools } from "@/lib/messages";
import { takeReply } from "@/lib/notification-reply";
import { choosePhotoSource, pickPhotos, uploadPhoto, type PickedPhoto } from "@/lib/photos";
import { FramedInput } from "@/ui/framed-input";
import { theme } from "@/ui/theme";
import {
  ActionsSheet,
  MicButton,
  PhotosSheet,
  RecordingBar,
  SlotsSheet,
  TemplatesManagerSheet,
  TemplatesSheet,
  uploadProblem,
  useVoiceRecorder,
  type Sheet,
} from "./rich";

const t = fr.messages;
const { colors, font, radius, spacing } = theme;

/**
 * Saisie d'un message (F-40), contrôlé comme sur le site (2 000 caractères au plus), et photo
 * jointe : prise de vue ou photothèque (10 photos au plus, F-491), réduite sur le téléphone puis
 * vérifiée par process-upload. Le texte commencé est gardé sur le téléphone, message et note interne
 * chacun de son côté : une note ne revient jamais dans le message au client. La pièce choisie attend dans le champ et part avec le texte, après lui (F-268, P2-10) : la photo
 * n'arrive plus avant la phrase qui l'annonce. Envoi instantané (ADR 0195) : le champ se vide et
 * le message s'affiche aussitôt (`onPending`) ; en cas d'échec, le texte revient dans le champ
 * avec l'erreur. « Envoyer » répond dès le toucher (F-268, P2-16 bis) : clavier ouvert, le premier
 * appui était perdu. Refonte « Nette » (lot 4) : rond trombone, champ arrondi sur fond crème
 * (« Écrire à Thomas… »), rond d'envoi bleu.
 */
export function Composer({
  chantierId,
  onSent,
  onPending,
  onPendingPhoto,
  placeholder = t.composerPlaceholder,
  tools,
  onQuote,
}: {
  chantierId: string;
  /** Invite du champ (« Écrire à Thomas… »). */
  placeholder?: string;
  onSent: () => void | Promise<void>;
  /** Message affiché avant la réponse du serveur ; renvoie de quoi le retirer. */
  onPending?: (body: string) => () => void;
  /** Photo affichée dans le fil dès qu'elle est choisie, le temps de l'envoi (F-264). */
  onPendingPhoto?: (uri: string) => () => void;
  /** Outils de l'entreprise (F-331) : actions, réponses toutes faites, notes internes. */
  tools?: ConversationTools | null;
  /** « Voir le devis » de la feuille d'actions. */
  onQuote?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [message, writeMessage] = useDraft(`message.${chantierId}`);
  const [note, writeNote] = useDraft(`note.${chantierId}`);
  const [noteOpen, setNoteOpen] = useState(false);
  const noteMode = Boolean(tools) && (noteOpen || note !== "");
  const body = noteMode ? note : message;
  const setBody = noteMode ? writeNote : writeMessage;
  /** Rendu au champ, avec ce qui a pu être tapé entre-temps. */
  const giveBack = (text: string) =>
    writeMessage((now) => (now.trim() && now !== text ? `${text}\n${now}` : text));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // « Envoyer » reste en place tant que le doigt y est : remplacé dessous par le micro, il gardait la
  // main et le toucher suivant, n'importe où sur l'écran, ne faisait rien (F-458).
  const [held, setHeld] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const uploading = progress !== null;
  const [attachments, setAttachments] = useState<PickedPhoto[]>([]);
  const full = attachments.length >= MAX_MESSAGE_FILES;
  // Garde contre un double envoi (toucher puis relâcher) avant que l'état ne soit relu.
  const busy = useRef(false);
  const inputRef = useRef<TextInputInstance>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [templates, setTemplates] = useState<MessageTemplate[]>(tools?.templates ?? []);
  const [voiceSending, setVoiceSending] = useState(false);
  const voice = useVoiceRecorder(async (uri, seconds) => {
    setVoiceSending(true);
    const status = await uploadVoice(chantierId, uri, seconds);
    setVoiceSending(false);
    if (status !== "ok") {
      haptic.error();
      setError(t.attachErrors[status as keyof typeof t.attachErrors] ?? t.voice.failed);
      return;
    }
    haptic.tap();
    await onSent();
  });
  const fill = (text: string) =>
    fillMessageTemplate(text, { firstName: tools?.firstName, visit: tools?.visitLabel });
  const putInField = (text: string) => {
    setSheet(null);
    setBody(text);
    setTimeout(() => inputRef.current?.focus(), 400);
  };

  /** Note interne (F-331) : enregistrée, jamais montrée au client. */
  async function sendNote() {
    const text = body.trim();
    if (!text || busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    const failed = await sendInternalNote(chantierId, text);
    setPending(false);
    busy.current = false;
    if (failed) {
      haptic.error();
      return setError(failed);
    }
    haptic.tap();
    writeNote("");
    setNoteOpen(false);
    await onSent();
  }

  /** Texte envoyé tel quel (réponse toute faite, notification) ; rendu au champ s'il n'est pas parti. */
  async function sendText(text: string) {
    setSheet(null);
    const remove = onPending?.(text);
    const failed = await sendMessage(chantierId, text);
    if (failed) {
      remove?.();
      haptic.error();
      giveBack(text);
      return setError(failed);
    }
    haptic.tap();
    await onSent();
    remove?.();
  }

  // Réponse tapée dans la notification (F-381) : envoyée à l'ouverture.
  const sendReply = useEffectEvent(async () => {
    const reply = takeReply(chantierId);
    if (reply) await sendText(reply);
  });
  useEffect(() => {
    const timer = setTimeout(() => void sendReply(), 0);
    return () => clearTimeout(timer);
  }, []);

  async function attach() {
    if (uploading || full) return;
    const source = await choosePhotoSource(t.attach);
    if (!source) return;
    const picked = await pickPhotos(source, MAX_MESSAGE_FILES - attachments.length);
    if ("error" in picked) return setError(picked.error);
    if (picked.photos.length === 0) return;
    setError(null);
    setAttachments((list) => [...list, ...picked.photos].slice(0, MAX_MESSAGE_FILES));
  }

  /** Photos envoyées après le texte, l'une après l'autre et dans l'ordre ; le reste attend ici. */
  async function sendAttachments(photos: PickedPhoto[]) {
    setProgress({ done: 1, total: photos.length });
    // Toutes dans le fil dès le départ ; elles laissent la place une fois le fil relu.
    const bubbles = photos.map((photo) => (photo.pdf ? undefined : onPendingPhoto?.(photo.uri)));
    const result = await uploadBatch(
      photos,
      (photo) => uploadPhoto({ purpose: "message_attachment", chantierId }, photo),
      (done, total) => setProgress({ done, total }),
    );
    setProgress(null);
    setAttachments((list) => [...result.left, ...list]);
    const problem = uploadProblem(result, t.attachLeft);
    if (problem) {
      haptic.error();
      setError(problem);
    } else haptic.tap();
    if (result.added > 0) await onSent();
    bubbles.forEach((remove) => remove?.());
  }

  async function send() {
    if (busy.current || pending || uploading) return;
    const photos = attachments;
    const hasText = body.trim().length > 0;
    if (!hasText && photos.length === 0) return;
    let text: string | null = null;
    if (hasText) {
      const parsed = conversationMessageSchema.safeParse({ body });
      if (!parsed.success) {
        setError(z.flattenError(parsed.error).fieldErrors.body?.[0] ?? null);
        return;
      }
      text = parsed.data.body;
    }
    busy.current = true;
    setError(null);
    setAttachments([]);
    if (text !== null) {
      setPending(true);
      writeMessage("");
      const remove = onPending?.(text);
      const failed = await sendMessage(chantierId, text);
      setPending(false);
      if (failed) {
        remove?.();
        giveBack(text);
        setAttachments((list) => [...photos, ...list]);
        haptic.error();
        busy.current = false;
        return setError(failed);
      }
      haptic.tap();
      if (photos.length === 0) {
        await onSent();
        remove?.();
        busy.current = false;
        return;
      }
      // Relu en même temps que les photos partent : le texte reste à l'écran.
      void Promise.resolve(onSent()).then(() => remove?.());
    }
    await sendAttachments(photos);
    busy.current = false;
  }

  const empty = !body.trim() && attachments.length === 0;
  const showMic = empty && !noteMode && !voice.active && !voiceSending;
  return (
    <View style={[styles.composer, { paddingBottom: insets.bottom + spacing(2) }]}>
      {progress ? (
        <Text role="status" style={styles.status}>
          {progress.total > 1 ? t.uploadingMany(progress.done, progress.total) : t.uploading}
        </Text>
      ) : null}
      {error ? (
        <Text role="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {voice.error ? (
        <Text role="alert" style={styles.error}>
          {voice.error}
        </Text>
      ) : null}
      {noteMode ? (
        <View style={styles.noteMode}>
          <Lock size={13} color={colors.foreground} />
          <Text style={styles.noteModeText}>{t.note.mode}</Text>
          <Pressable
            role="button"
            hitSlop={8}
            onPress={() => {
              // Quitter la note : son texte passe dans le champ du message, comme avant.
              if (note) giveBack(note);
              writeNote("");
              setNoteOpen(false);
            }}
          >
            <Text style={styles.noteModeLeave}>{t.note.leave}</Text>
          </Pressable>
        </View>
      ) : null}
      {attachments.length > 0 ? (
        <View style={styles.attached}>
          {attachments.map((photo, i) => (
            <View key={photo.uri} style={styles.attachedItem}>
              {photo.pdf ? (
                <View style={[styles.thumb, styles.thumbPdf]}>
                  <FileText size={20} color={colors["primary-strong"]} />
                </View>
              ) : (
                <Image source={{ uri: photo.uri }} style={styles.thumb} alt="" />
              )}
              <Pressable
                role="button"
                aria-label={attachments.length > 1 ? t.removePhoto(i + 1) : t.removeAttachment}
                hitSlop={10}
                onPress={() => setAttachments((list) => list.filter((p) => p !== photo))}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
              >
                <X size={13} strokeWidth={2.6} color={colors.surface} />
              </Pressable>
            </View>
          ))}
          <Text style={styles.attachedText} numberOfLines={2}>
            {attachments.length > 1
              ? t.attachedMany(attachments.length)
              : attachments[0]?.pdf
                ? t.attachedPdf(attachments[0].pdf.name)
                : t.attached}
          </Text>
        </View>
      ) : null}
      <View style={styles.row}>
        {voice.active || voiceSending ? (
          <RecordingBar
            elapsed={voice.elapsed}
            sending={voiceSending}
            onCancel={() => void voice.stop(true)}
            onSend={() => void voice.stop(false)}
          />
        ) : (
          <>
            {tools ? (
              <>
                <Pressable
                  role="button"
                  aria-label={t.actions.open}
                  onPress={() => setSheet("actions")}
                  style={({ pressed }) => [styles.attach, pressed && styles.pressed]}
                >
                  <Plus size={20} color={colors.foreground} />
                </Pressable>
                <Pressable
                  role="button"
                  aria-label={t.templates.open}
                  onPress={() => setSheet("templates")}
                  style={({ pressed }) => [styles.attach, pressed && styles.pressed]}
                >
                  <Zap size={20} color={colors.foreground} />
                </Pressable>
              </>
            ) : (
              <Pressable
                role="button"
                aria-label={t.attach}
                aria-disabled={uploading || full}
                disabled={uploading || full}
                onPress={attach}
                style={({ pressed }) => [
                  styles.attach,
                  uploading && styles.sendDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {uploading ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <Paperclip size={20} color={colors.foreground} />
                )}
              </Pressable>
            )}
            <FramedInput
              inputRef={inputRef}
              aria-label={t.composerLabel}
              value={body}
              onChangeText={(value) => {
                // Vider la note ne fait pas revenir au message au client.
                if (noteMode) setNoteOpen(true);
                setBody(value);
                setError(null);
              }}
              placeholder={noteMode ? t.note.placeholder : placeholder}
              placeholderTextColor={colors["subtle-foreground"]}
              maxLength={MESSAGE_MAX_LENGTH}
              editable={!(noteMode && pending)}
              multiline
              frame={[styles.frame, noteMode && styles.frameNote]}
              style={styles.input}
            />
            {showMic && !held ? (
              <MicButton onPress={() => void voice.start()} disabled={uploading} />
            ) : (
              <Pressable
                role="button"
                aria-label={noteMode ? t.note.send : t.send}
                aria-disabled={empty || pending || uploading}
                disabled={empty || pending || uploading}
                // Dès le toucher : clavier ouvert, un appui « relâché » pouvait se perdre (P2-16 bis).
                onPressIn={() => {
                  setHeld(true);
                  void (noteMode ? sendNote() : send());
                }}
                onPressOut={() => setHeld(false)}
                style={({ pressed }) => [
                  styles.send,
                  (empty || pending || uploading) && styles.sendDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {pending || uploading ? (
                  <ActivityIndicator color={colors["primary-foreground"]} />
                ) : (
                  <Send size={18} strokeWidth={2.2} color={colors["primary-foreground"]} />
                )}
              </Pressable>
            )}
          </>
        )}
      </View>
      {tools ? (
        <>
          <ActionsSheet
            visible={sheet === "actions"}
            tools={tools}
            onClose={() => setSheet(null)}
            onPick={setSheet}
            onAttach={() => {
              setSheet(null);
              setTimeout(() => void attach(), 400);
            }}
            onAddress={() => tools.address && putInField(t.actions.addressText(tools.address))}
            onNote={() => {
              setSheet(null);
              if (!noteMode) {
                writeNote(message);
                writeMessage("");
              }
              setNoteOpen(true);
              setTimeout(() => inputRef.current?.focus(), 400);
            }}
            onQuote={() => {
              setSheet(null);
              onQuote?.();
            }}
          />
          <TemplatesSheet
            visible={sheet === "templates"}
            templates={templates}
            fill={fill}
            canManage={tools.canManageTemplates}
            onClose={() => setSheet(null)}
            onSend={(text) => void sendText(text)}
            onEdit={putInField}
            onManage={() => setSheet("manage")}
          />
          {sheet === "manage" ? (
            <TemplatesManagerSheet
              visible
              templates={templates}
              onClose={() => setSheet("templates")}
              onSaved={(list) => {
                setTemplates(list);
                setSheet("templates");
              }}
            />
          ) : null}
          <SlotsSheet
            visible={sheet === "slots"}
            chantierId={chantierId}
            onClose={() => setSheet(null)}
            onDone={() => {
              setSheet(null);
              void onSent();
            }}
          />
          <PhotosSheet
            visible={sheet === "photos"}
            chantierId={chantierId}
            onClose={() => setSheet(null)}
            onDone={() => {
              setSheet(null);
              void onSent();
            }}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  composer: {
    gap: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(4),
    paddingTop: spacing(3),
  },
  row: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  frame: {
    flex: 1,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  input: {
    minHeight: theme.touchTarget - 2,
    maxHeight: 138,
    paddingHorizontal: spacing(4),
    paddingTop: 11,
    paddingBottom: 11,
    fontFamily: font.regular,
    // 16 px au moins : pas de zoom de l'iPhone sur le champ.
    fontSize: 16,
    color: colors.foreground,
  },
  send: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  attach: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  sendDisabled: { opacity: 0.5 },
  frameNote: { borderColor: colors.warning, backgroundColor: colors["warning-soft"] },
  noteMode: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
    backgroundColor: colors["warning-soft"],
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2),
  },
  noteModeText: { flex: 1, fontFamily: font.semibold, fontSize: 12, color: colors.foreground },
  noteModeLeave: {
    fontFamily: font.semibold,
    fontSize: 12,
    color: colors.foreground,
    textDecorationLine: "underline",
  },
  attached: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing(2.5),
    borderRadius: 14,
    backgroundColor: colors.background,
    padding: spacing(2.5),
  },
  attachedItem: { width: 48, height: 48 },
  thumb: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors["primary-soft"] },
  thumbPdf: { alignItems: "center", justifyContent: "center" },
  attachedText: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 140,
    fontFamily: font.regular,
    fontSize: 13,
    color: colors.label,
  },
  remove: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.foreground,
  },
  pressed: { opacity: 0.8 },
  status: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  error: { fontFamily: font.regular, fontSize: 13, color: colors.danger },
});
