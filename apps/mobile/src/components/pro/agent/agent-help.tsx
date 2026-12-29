import { StyleSheet, Text, View } from "react-native";
import { FicheCard } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import type { Agent } from "@/lib/agent";
import { useAssistant } from "@/lib/assistant";
import { theme } from "@/ui/theme";
import { AssistantFace, useOpenAgent } from "./agent-bell";
import { Chips } from "./agent-brief";

const t = fr.proAgent.help;
const { colors, font, spacing } = theme;

/** En haut de « Aide et contact » : les questions partent dans la discussion (F-427, ADR 0595). */
export function AgentHelp({ agent }: { agent: Agent }) {
  const open = useOpenAgent();
  const who = useAssistant();
  return (
    <FicheCard padding={4.5} gap={3.5}>
      <View style={styles.head}>
        <AssistantFace size={46} />
        <View style={styles.texts}>
          <Text role="heading" style={styles.title}>
            {t.title(who.name)}
          </Text>
          <Text style={styles.lead}>{t.text(who.Il)}</Text>
        </View>
      </View>
      <Chips
        items={fr.help.assistant.quick}
        onPick={(question) => {
          void agent.ask(question);
          open(false);
        }}
      />
      <Text style={styles.lead}>{t.tip}</Text>
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: font.bold, fontSize: 17, color: colors.foreground },
  lead: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
});
