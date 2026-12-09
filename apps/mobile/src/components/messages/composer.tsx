import { MESSAGE_MAX_LENGTH } from "@menao/core";
import { conversationMessageSchema } from "@menao/validation";
import { Paperclip, Send } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { sendMessage } from "@/lib/messages";
import { choosePhotoSource, pickPhotos, uploadPhoto } from "@/lib/photos";
import { theme } from "@/ui/theme";

const t = fr.messages;
const { colors, font, radius, spacing } = theme;

/**
 * Saisie d'un message (F-40), contrôlé comme sur le site (2 000 caractères au plus), et photo
 * jointe : prise de vue ou photothèque, réduite sur le téléphone puis vérifiée par process-upload.
 * Envoi instantané (ADR 0195) : le champ se vide et le message s'affiche aussitôt (`onPending`) ;
 * en cas d'échec, le texte revient dans le champ avec l'erreur. Refonte « Nette » (lot 4) : rond
 * trombone, champ arrondi sur fond crème (« Écrire à Thomas… »), rond d'envoi bleu.
 */
export function Composer({
  chantierId,
  onSent,
  onPending,
  onPendingPhoto,
  placeholder = t.composerPlaceholder,
}: {
  chantierId: string;
  /** Invite du champ (« Écrire à Thomas… »). */
  placeholder?: string;
  onSent: () => void | Promise<void>;
  /** Message affiché avant la réponse du serveur ; renvoie de quoi le retirer. */
  onPending?: (body: string) => () => void;
  /** Photo affichée dans le fil dès qu'elle est choisie, le temps de l'envoi (F-264). */
  onPendingPhoto?: (uri: string) => () => void;
}) {
  const insets = useSafeAreaInsets();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function attach() {
    if (uploading) return;
    const source = await choosePhotoSource(t.attach);
    if (!source) return;
    const picked = await pickPhotos(source);
    if ("error" in picked) return setError(picked.error);
    const photo = picked.photos[0];
    if (!photo) return;
    setError(null);
    setUploading(true);
    const remove = photo.pdf ? undefined : onPendingPhoto?.(photo.uri);
    const status = await uploadPhoto({ purpose: "message_attachment", chantierId }, photo);
    setUploading(false);
    if (status === "ok") {
      await onSent();
      return remove?.();
    }
    remove?.();
    setError(t.attachErrors[status as keyof typeof t.attachErrors] ?? t.attachErrors.failed);
  }

  async function send() {
    if (pending) return;
    const parsed = conversationMessageSchema.safeParse({ body });
    if (!parsed.success) {
      setError(z.flattenError(parsed.error).fieldErrors.body?.[0] ?? null);
      return;
    }
    setError(null);
    setPending(true);
    const text = parsed.data.body;
    setBody("");
    const remove = onPending?.(text);
    const failed = await sendMessage(chantierId, text);
    setPending(false);
    if (failed) {
      remove?.();
      setBody(text);
      haptic.error();
      return setError(failed);
    }
    haptic.tap();
    await onSent();
    remove?.();
  }

  const empty = !body.trim();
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
      <View style={styles.row}>
        <Pressable
          role="button"
          aria-label={t.attach}
          aria-disabled={uploading}
          disabled={uploading}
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
        <TextInput
          aria-label={t.composerLabel}
          value={body}
          onChangeText={(value) => {
            setBody(value);
            setError(null);
          }}
          placeholder={placeholder}
          placeholderTextColor={colors["subtle-foreground"]}
          maxLength={MESSAGE_MAX_LENGTH}
          multiline
          style={styles.input}
        />
        <Pressable
          role="button"
          aria-label={t.send}
          aria-disabled={empty || pending}
          disabled={empty || pending}
          onPress={send}
          style={({ pressed }) => [
            styles.send,
            (empty || pending) && styles.sendDisabled,
            pressed && styles.pressed,
          ]}
        >
          {pending ? (
            <ActivityIndicator color={colors["primary-foreground"]} />
          ) : (
            <Send size={18} strokeWidth={2.2} color={colors["primary-foreground"]} />
          )}
        </Pressable>
      </View>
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
  input: {
    flex: 1,
    minHeight: theme.touchTarget,
    maxHeight: 140,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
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
  pressed: { opacity: 0.8 },
  status: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  error: { fontFamily: font.regular, fontSize: 13, color: colors.danger },
});
