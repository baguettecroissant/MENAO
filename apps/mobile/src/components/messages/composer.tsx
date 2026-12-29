import { MESSAGE_MAX_LENGTH, fillMessageTemplate, type MessageTemplate } from "@menao/core";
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
  useVoiceRecorder,
  type Sheet,
} from "./rich";

const t = fr.messages;
const { colors, font, radius, spacing } = theme;

/**
 * Saisie d'un message (F-40), contrôlé comme sur le site (2 000 caractères au plus), et photo
 * jointe : prise de vue ou photothèque, réduite sur le téléphone puis vérifiée par process-upload.
 * La pièce choisie attend dans le champ et part avec le texte, après lui (F-268, P2-10) : la photo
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
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // « Envoyer » reste en place tant que le doigt y est : remplacé dessous par le micro, il gardait la
  // main et le toucher suivant, n'importe où sur l'écran, ne faisait rien (F-458).
  const [held, setHeld] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [attachment, setAttachment] = useState<PickedPhoto | null>(null);
  // Garde contre un double envoi (toucher puis relâcher) avant que l'état ne soit relu.
  const busy = useRef(false);
  const inputRef = useRef<TextInputInstance>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [noteMode, setNoteMode] = useState(false);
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
    setBody("");
    setNoteMode(false);
    await onSent();
  }

  /** Réponse toute faite envoyée telle quelle ; vrai si elle est partie. */
  async function sendText(text: string): Promise<boolean> {
    setSheet(null);
    const remove = onPending?.(text);
    const failed = await sendMessage(chantierId, text);
    if (failed) {
      remove?.();
      haptic.error();
      setError(failed);
      return false;
    }
    haptic.tap();
    await onSent();
    remove?.();
    return true;
  }

  // Réponse tapée dans la notification (F-381) : envoyée à l'ouverture, rendue au champ si elle
  // n'est pas partie.
  const sendReply = useEffectEvent(async () => {
    const reply = takeReply(chantierId);
    if (reply && !(await sendText(reply))) setBody(reply);
  });
  useEffect(() => {
    const timer = setTimeout(() => void sendReply(), 0);
    return () => clearTimeout(timer);
  }, []);

  async function attach() {
    if (uploading) return;
    const source = await choosePhotoSource(t.attach);
    if (!source) return;
    const picked = await pickPhotos(source);
    if ("error" in picked) return setError(picked.error);
    const photo = picked.photos[0];
    if (!photo) return;
    setError(null);
    setAttachment(photo);
  }

  /** Pièce jointe envoyée seule (après le texte) ; vrai si elle est partie. */
  async function sendAttachment(photo: PickedPhoto): Promise<boolean> {
    setUploading(true);
    const remove = photo.pdf ? undefined : onPendingPhoto?.(photo.uri);
    const status = await uploadPhoto({ purpose: "message_attachment", chantierId }, photo);
    setUploading(false);
    remove?.();
    if (status === "ok") return true;
    setAttachment(photo);
    setError(t.attachErrors[status as keyof typeof t.attachErrors] ?? t.attachErrors.failed);
    return false;
  }

  async function send() {
    if (busy.current || pending || uploading) return;
    const photo = attachment;
    const hasText = body.trim().length > 0;
    if (!hasText && !photo) return;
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
    setAttachment(null);
    if (text !== null) {
      setPending(true);
      setBody("");
      const remove = onPending?.(text);
      const failed = await sendMessage(chantierId, text);
      setPending(false);
      if (failed) {
        remove?.();
        setBody(text);
        setAttachment(photo);
        haptic.error();
        busy.current = false;
        return setError(failed);
      }
      haptic.tap();
      if (!photo) {
        await onSent();
        remove?.();
        busy.current = false;
        return;
      }
      remove?.();
    }
    if (photo) {
      const sent = await sendAttachment(photo);
      if (sent) haptic.tap();
    }
    busy.current = false;
    await onSent();
  }

  const empty = !body.trim() && !attachment;
  const showMic = empty && !noteMode && !voice.active && !voiceSending;
  return (
    <View style={[styles.composer, { paddingBottom: insets.bottom + spacing(2) }]}>
      {uploading ? (
        <Text role="status" style={styles.status}>
          {t.uploading}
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
          <Pressable role="button" hitSlop={8} onPress={() => setNoteMode(false)}>
            <Text style={styles.noteModeLeave}>{t.note.leave}</Text>
          </Pressable>
        </View>
      ) : null}
      {attachment ? (
        <View style={styles.attached}>
          {attachment.pdf ? (
            <FileText size={20} color={colors["primary-strong"]} />
          ) : (
            <Image source={{ uri: attachment.uri }} style={styles.thumb} alt="" />
          )}
          <Text style={styles.attachedText} numberOfLines={2}>
            {attachment.pdf ? t.attachedPdf(attachment.pdf.name) : t.attached}
          </Text>
          <Pressable
            role="button"
            aria-label={t.removeAttachment}
            hitSlop={8}
            onPress={() => setAttachment(null)}
            style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
          >
            <X size={16} color={colors.foreground} />
          </Pressable>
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
                aria-disabled={uploading || attachment !== null}
                disabled={uploading || attachment !== null}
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
                setBody(value);
                setError(null);
              }}
              placeholder={noteMode ? t.note.placeholder : placeholder}
              placeholderTextColor={colors["subtle-foreground"]}
              maxLength={MESSAGE_MAX_LENGTH}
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
              setNoteMode(true);
              putInField(body);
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
    alignItems: "center",
    gap: spacing(2.5),
    borderRadius: 14,
    backgroundColor: colors.background,
    padding: spacing(2),
  },
  thumb: { width: 44, height: 44, borderRadius: 10, backgroundColor: colors["primary-soft"] },
  attachedText: { flex: 1, fontFamily: font.regular, fontSize: 13, color: colors.label },
  remove: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.8 },
  status: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  error: { fontFamily: font.regular, fontSize: 13, color: colors.danger },
});
