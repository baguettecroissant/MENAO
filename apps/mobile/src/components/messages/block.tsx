import type { ConversationLock } from "@menao/core";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { setConversationBlock } from "@/lib/messages";
import { Button, Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.messages;
const { colors, font, spacing } = theme;

type BlockProps = {
  chantierId: string;
  otherName: string;
  /** Espace de l'artisan : le blocage vaut pour toute l'entreprise. */
  artisan: boolean;
  onChange: () => void | Promise<void>;
};

/** « Vous avez bloqué … », ou l'entreprise tout entière côté artisan. */
const blockedText = (artisan: boolean, name: string) =>
  artisan ? t.block.company(name) : t.block.mine(name);

/** Envoi du blocage ou du déblocage, avec son erreur affichable. */
function useBlock(chantierId: string, onChange: BlockProps["onChange"]) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function set(blocked: boolean): Promise<boolean> {
    setBusy(true);
    setError(null);
    const failed = await setConversationBlock(chantierId, blocked);
    if (failed) {
      haptic.error();
      setError(failed);
    } else {
      haptic.success();
      await onChange();
    }
    setBusy(false);
    return failed === null;
  }
  return { busy, error, set };
}

/** « Bloquer … ? » (F-344) : ce que le blocage change, et ce qui continue ; ou « Débloquer ». */
export function BlockSheet({
  visible,
  onClose,
  blocked,
  chantierId,
  otherName,
  artisan,
  onChange,
}: BlockProps & { visible: boolean; onClose: () => void; blocked: boolean }) {
  const { busy, error, set } = useBlock(chantierId, onChange);
  const submit = async () => {
    if (await set(!blocked)) onClose();
  };
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={blocked ? blockedText(artisan, otherName) : t.block.title(otherName)}
      closeLabel={t.block.cancel}
    >
      {blocked ? null : (
        <View style={styles.effects}>
          {t.block.effects[artisan ? "artisan" : "client"].map((line) => (
            <View key={line} style={styles.effect}>
              <Text style={styles.effectText} aria-hidden>
                •
              </Text>
              <Text style={[styles.effectText, styles.flex]}>{line}</Text>
            </View>
          ))}
        </View>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        label={blocked ? t.block.undo : t.block.confirm}
        variant={blocked ? "secondary" : "danger"}
        loading={busy}
        onPress={() => void submit()}
      />
    </BottomSheet>
  );
}

/** Bas de la conversation quand l'écriture est fermée : raison, et « Débloquer » pour qui le peut. */
export function LockedNotice({
  lock,
  canUnblock,
  chantierId,
  otherName,
  artisan,
  onChange,
}: BlockProps & { lock: NonNullable<ConversationLock>; canUnblock: boolean }) {
  const { busy, error, set } = useBlock(chantierId, onChange);
  const mine = lock === "bloque_par_moi";
  const text = mine
    ? blockedText(artisan, otherName)
    : lock === "bloque"
      ? t.block.theirs
      : t.closed;
  return (
    <View style={styles.locked}>
      <Text style={styles.lockedText}>{text}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {mine && canUnblock ? (
        <Button
          label={t.block.undo}
          variant="secondary"
          loading={busy}
          onPress={() => void set(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  effects: { gap: spacing(2) },
  effect: { flexDirection: "row", gap: spacing(2) },
  effectText: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  locked: {
    gap: spacing(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(4),
  },
  lockedText: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
});
