import {
  agentCardDetails,
  agentCardLink,
  agentTypography,
  departureSaid,
  smsHref,
  type AgentCard,
  spaceButton,
} from "@menao/core";
import { Check, MessageSquareText, Undo2 } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { ReduceMotion, ZoomIn } from "react-native-reanimated";
import { capitalize, FicheButton } from "@/components/pro/fiche-kit";
import { CheckRow } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import type { Agent } from "@/lib/agent";
import { agentRoute } from "@/lib/agent-route";
import { formatPhone } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useNow } from "@/lib/preparations";
import { FramedInput } from "@/ui/framed-input";
import { theme } from "@/ui/theme";
import { AgentLinkButton, MAPS } from "./agent-link";
import { AgentQuoteTable } from "./agent-table";
import { Leaving } from "./board-parts";

const t = fr.proAgent.card;
const { colors, font, radius, spacing } = theme;

const line = (text: string) => capitalize(agentTypography(text));

/** Fait, annulé ou laissé de côté : une ligne, avec de quoi revenir en arrière. */
function SettledCard({
  card,
  undo,
  busy,
  link,
}: {
  card: AgentCard;
  undo: () => void;
  busy: boolean;
  link: ReactNode;
}) {
  const { view, status } = card;
  if (status !== "faite") {
    return (
      <Text style={styles.gone}>
        <Text style={styles.goneState}>{status === "annulee" ? t.undone : t.dropped}</Text>
        {"  "}
        <Text style={styles.goneTitle}>{agentTypography(view.titre)}</Text>
      </Text>
    );
  }
  return (
    <View style={[styles.card, styles.done]}>
      <View style={styles.doneHead}>
        <Animated.View
          entering={ZoomIn.duration(220).reduceMotion(ReduceMotion.System)}
          style={styles.tick}
        >
          <Check size={15} strokeWidth={3} color={colors.success} />
        </Animated.View>
        <View style={styles.doneText}>
          <Text style={styles.doneTitle}>{agentTypography(view.fait)}</Text>
          {agentCardDetails(view).map((detail) => (
            <Text key={detail} style={styles.detail}>
              {line(detail)}
            </Text>
          ))}
          {view.texte ? (
            <Text numberOfLines={4} style={styles.detail}>
              {agentTypography(`« ${view.texte} »`)}
            </Text>
          ) : null}
        </View>
        {card.reversible ? (
          <Pressable
            role="button"
            onPress={undo}
            disabled={busy}
            hitSlop={8}
            style={({ pressed }) => [styles.undo, (pressed || busy) && styles.dim]}
          >
            <Undo2 size={16} color={colors["muted-foreground"]} />
            <Text style={styles.undoText}>{t.undo}</Text>
          </Pressable>
        ) : null}
      </View>
      {view.tableau ? <AgentQuoteTable table={view.tableau} /> : null}
      {link}
    </View>
  );
}

/** Accordé depuis « C'est prêt » (F-510) : il part dans quelques minutes, et s'arrête encore. */
function LeavingCard({ card, agent }: { card: AgentCard; agent: Agent }) {
  const now = useNow();
  return (
    <Leaving
      text={agentTypography(card.view.titre)}
      detail={card.part_le ? fr.proAgent.board.leaves(departureSaid(card.part_le, now)) : undefined}
      onPress={async () => {
        await agent.hold(card);
        return agent.refusalOf(card);
      }}
    />
  );
}

/**
 * Geste de l'assistante (F-422, F-427) : ce qui se défait est déjà fait, avec « Annuler » ; ce qui
 * part chez un client attend ici, texte modifiable, qu'on le confirme. Un SMS part du téléphone de
 * l'artisan, qui le relit une dernière fois.
 */
export function ActionCard({ card, agent }: { card: AgentCard; agent: Agent }) {
  const { view } = card;
  const [busy, setBusy] = useState(false);
  // Envoi d'un devis (ADR 0552) : cochée à chaque envoi, jamais d'avance, pour ce devis-là.
  const shown = JSON.stringify([view.details, view.tableau]);
  const [checked, setChecked] = useState<string | null>(null);
  const agreed = checked === shown;
  const setAgreed = (yes: boolean) => setChecked(yes ? shown : null);
  const target = agentCardLink(card);
  const href = target && agentRoute(target, MAPS);
  const link = href ? (
    <AgentLinkButton
      href={href}
      label={
        t.open[target.ecran] ?? fr.proAgent.open[target.ecran] ?? spaceButton(target.ecran) ?? ""
      }
    />
  ) : null;
  const act = async (work: Promise<void>) => {
    setBusy(true);
    await work;
    setBusy(false);
  };
  const run = () => {
    haptic.tap();
    void act(agent.run(card, agreed));
  };
  const text = agent.textOf(card);
  const error = agent.refusalOf(card);
  const refused = error ? (
    <Text role="alert" style={styles.error}>
      {agentTypography(error)}
    </Text>
  ) : null;
  if (card.status === "programmee") return <LeavingCard card={card} agent={agent} />;
  if (card.status !== "a_confirmer") {
    return (
      <View style={styles.settled}>
        <SettledCard card={card} busy={busy} undo={() => void act(agent.undo(card))} link={link} />
        {refused}
      </View>
    );
  }
  const sms = card.kind === "sms";
  return (
    <View style={[styles.card, styles.waiting]}>
      <View style={styles.head}>
        <Text style={styles.title}>{agentTypography(view.titre)}</Text>
        {agentCardDetails(view).map((detail) => (
          <Text key={detail} style={styles.detail}>
            {line(detail)}
          </Text>
        ))}
        {view.telephone ? <Text style={styles.detail}>{formatPhone(view.telephone)}</Text> : null}
      </View>
      {view.tableau ? <AgentQuoteTable table={view.tableau} /> : null}
      {link}
      {view.texte !== undefined ? (
        <FramedInput
          aria-label={`${t.text} : ${view.titre}`}
          value={text}
          onChangeText={(next) => agent.setText(card, next)}
          onBlur={() => void agent.keepText(card)}
          maxLength={view.max}
          multiline
          frame={styles.frame}
          style={styles.input}
        />
      ) : null}
      {view.accord ? (
        <CheckRow label={agentTypography(view.accord)} checked={agreed} onChange={setAgreed} />
      ) : null}
      {refused}
      <View style={styles.buttons}>
        <FicheButton
          grow="fit"
          label={sms ? t.sms : view.bouton}
          icon={sms ? MessageSquareText : undefined}
          disabled={
            busy ||
            (view.texte !== undefined && !text.trim()) ||
            (view.accord !== undefined && !agreed)
          }
          onPress={() => {
            if (!sms) return run();
            Linking.openURL(smsHref(view.telephone ?? "", text.trim())).then(run, () =>
              haptic.error(),
            );
          }}
        />
        <Pressable
          role="button"
          onPress={() => void act(agent.drop(card))}
          disabled={busy}
          style={({ pressed }) => [styles.drop, (pressed || busy) && styles.dim]}
        >
          <Text style={styles.dropText}>{t.drop}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, backgroundColor: colors.surface },
  settled: { gap: spacing(1.5) },
  doneHead: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  done: {
    gap: spacing(3),
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: spacing(3),
  },
  tick: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors["success-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: { flex: 1, gap: 2 },
  doneTitle: { fontFamily: font.semibold, fontSize: 15, lineHeight: 21, color: colors.foreground },
  detail: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  undo: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 24 },
  undoText: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
  dim: { opacity: 0.5 },
  gone: {
    paddingHorizontal: spacing(1),
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  goneState: { fontFamily: font.semibold },
  goneTitle: { textDecorationLine: "line-through" },
  waiting: {
    gap: spacing(3),
    borderColor: "rgba(72, 105, 246, 0.35)",
    padding: 14,
    boxShadow: "0 1px 3px rgba(17, 23, 40, 0.06)",
  },
  head: { gap: 2 },
  title: { fontFamily: font.bold, fontSize: 15, lineHeight: 21, color: colors.foreground },
  frame: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  input: {
    minHeight: 80,
    maxHeight: 220,
    paddingHorizontal: spacing(3),
    paddingTop: 10,
    paddingBottom: 10,
    textAlignVertical: "top",
    fontFamily: font.regular,
    // 16 points au moins : pas de zoom de l'iPhone sur le champ.
    fontSize: 16,
    lineHeight: 22,
    color: colors.foreground,
  },
  error: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: colors.danger },
  buttons: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing(1) },
  drop: {
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing(3),
    borderRadius: radius.pill,
  },
  dropText: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
});
