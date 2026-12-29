import { agentInstant, agentTypography } from "@menao/core";
import { X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { capitalize, FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import type { Agent } from "@/lib/agent";
import { useAssistant } from "@/lib/assistant";
import { theme } from "@/ui/theme";

const t = fr.proAgent.memory;
const { colors, font, spacing } = theme;

type Item = { id: string; text: string; detail?: string };

function List({
  title,
  empty,
  items,
  onRemove,
}: {
  title: string;
  empty: string;
  items: readonly Item[];
  onRemove: (id: string) => void;
}) {
  return (
    <View style={styles.section}>
      <Text role="heading" style={styles.title}>
        {title}
      </Text>
      {items.length === 0 ? <Text style={styles.muted}>{empty}</Text> : null}
      {items.length > 0 ? (
        <View style={styles.list}>
          {items.map(({ id, text, detail }, at) => (
            <View key={id} style={[styles.row, at > 0 && styles.rowBorder]}>
              <View style={styles.rowText}>
                <Text style={styles.text}>{agentTypography(text)}</Text>
                {detail ? <Text style={styles.muted}>{capitalize(detail)}</Text> : null}
              </View>
              <Pressable
                role="button"
                aria-label={t.remove(text)}
                onPress={() => onRemove(id)}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
              >
                <X size={17} color={colors["muted-foreground"]} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Rappels à venir et ce que l'assistante retient : tout se voit et se supprime (F-422). */
export function AgentMemory({ agent, onCleared }: { agent: Agent; onCleared: () => void }) {
  const insets = useSafeAreaInsets();
  const { name } = useAssistant();
  const [sure, setSure] = useState(false);
  const { rappels = [], memoire = [], messages = [] } = agent.thread ?? {};
  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + spacing(6) }]}
    >
      <List
        title={t.reminders}
        empty={t.noReminders}
        items={rappels.map((r) => ({
          id: r.id,
          text: r.texte,
          detail: [agentInstant(r.le), r.chantier].filter(Boolean).join(" · "),
        }))}
        onRemove={(id) => void agent.forget("reminder", id)}
      />
      <List
        title={t.notes(name)}
        empty={t.noNotes}
        items={memoire.map((m) => ({ id: m.id, text: m.texte }))}
        onRemove={(id) => void agent.forget("note", id)}
      />
      {messages.length > 0 && !agent.working ? (
        <View style={styles.clear}>
          {sure ? (
            <>
              <Text style={styles.sure}>{t.clearSure}</Text>
              <View style={styles.choice}>
                <FicheButton
                  grow
                  label={t.clearYes}
                  variant="danger"
                  onPress={() => void agent.clear().then(onCleared)}
                />
                <FicheButton
                  grow
                  label={t.clearNo}
                  variant="secondary"
                  onPress={() => setSure(false)}
                />
              </View>
            </>
          ) : (
            <Pressable role="button" onPress={() => setSure(true)} style={styles.clearButton}>
              <Text style={styles.clearText}>{t.clear}</Text>
            </Pressable>
          )}
          <Text style={styles.muted}>{t.clearHint(name)}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    gap: spacing(6),
    paddingHorizontal: spacing(4),
    paddingTop: spacing(5),
  },
  section: { gap: spacing(2.5) },
  title: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  muted: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  list: {
    ...theme.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: "row", alignItems: "center", paddingLeft: 14, paddingRight: 4 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  rowText: { flex: 1, gap: 2, paddingVertical: spacing(3) },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
  remove: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: theme.touchTarget / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { backgroundColor: colors["primary-soft"] },
  clear: {
    marginTop: "auto",
    gap: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(4),
  },
  sure: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  choice: { flexDirection: "row", gap: spacing(2) },
  clearButton: { alignSelf: "flex-start", minHeight: theme.touchTarget, justifyContent: "center" },
  clearText: { fontFamily: font.semibold, fontSize: 15, color: colors.danger },
});
