import { agentToConfirm, teamCan, type TeamPermission } from "@menao/core";
import { router, type Href } from "expo-router";
import {
  AudioLines,
  CalendarX2,
  Camera,
  ChevronRight,
  FileText,
  Mic,
  ReceiptEuro,
  Share2,
  StickyNote,
  UserPlus,
  type LucideIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { ExampleLock } from "@/components/examples";
import { AssistantFace, useOpenAgent } from "@/components/pro/agent/agent-bell";
import { fr } from "@/i18n/fr";
import { useAgent } from "@/lib/agent";
import { useAssistant } from "@/lib/assistant";
import { useExamplesActive } from "@/lib/examples";
import { useTeamPosition } from "@/lib/team";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuickActions;
const { colors, font, radius, spacing } = theme;

type Action = {
  key: string;
  icon: LucideIcon;
  title: string;
  detail?: string;
  href: Href;
  /** Action réservée aux places qui ont ce droit (ADR 0241). */
  team?: TeamPermission;
  /** Ouverte aussi dans les exemples (ADR 0184). */
  example?: boolean;
  /** Seulement quand l'assistante est en service. */
  assistant?: boolean;
};

const ACTIONS: Action[] = [
  {
    key: "devis",
    icon: FileText,
    title: t.quote,
    detail: t.quoteDetail,
    href: { pathname: "/pro-choisir", params: { action: "devis" } },
    team: "money",
    example: true,
  },
  {
    key: "visite",
    icon: Mic,
    title: fr.proAgent.visit.action,
    detail: fr.proAgent.visit.actionDetail,
    href: { pathname: "/pro-assistante", params: { visite: "1" } },
    team: "money",
    assistant: true,
  },
  {
    key: "depense",
    icon: ReceiptEuro,
    title: t.expense,
    detail: t.expenseDetail,
    href: "/pro-depense/nouvelle",
    team: "money",
  },
  {
    key: "photo",
    icon: Camera,
    title: t.photo,
    detail: t.photoDetail,
    href: { pathname: "/pro-choisir", params: { action: "photo" } },
  },
  { key: "note", icon: StickyNote, title: t.note, detail: t.noteDetail, href: "/pro-note" },
  {
    key: "agenda",
    icon: CalendarX2,
    title: t.agenda,
    detail: t.agendaDetail,
    href: { pathname: "/pro-agenda/nouveau", params: { type: "creneau" } },
    team: "agenda",
    example: true,
  },
  {
    key: "client",
    icon: UserPlus,
    title: t.client,
    href: { pathname: "/pro-clients", params: { ajouter: "client" } },
    team: "money",
  },
  { key: "fiche", icon: Share2, title: t.share, href: "/pro-partager", team: "storefront" },
];

/**
 * « Que voulez-vous faire ? », au milieu de la barre du bas de l'artisan (F-455, F-456) : Manon
 * d'abord, puis la même liste que sur le site au téléphone. Actions existantes seulement, aucun
 * achat d'abonnement (règle 10).
 */
export function QuickActions({ open, onClose }: { open: boolean; onClose: () => void }) {
  const example = useExamplesActive();
  const position = useTeamPosition();
  const { name } = useAssistant();
  const { thread, working } = useAgent();
  const ask = useOpenAgent();
  const confirms = working ? 0 : agentToConfirm(thread?.messages.at(-1));
  // L'assistant travaille ou attend une réponse : sa discussion s'ouvre pour la lire, sans l'écoute.
  const news = working
    ? fr.proAgent.working(name)
    : confirms > 0
      ? fr.proAgent.toast.waiting(confirms)
      : null;
  const actions = ACTIONS.filter(
    ({ team, assistant }) =>
      (!assistant || !!thread) && (!team || !position || teamCan(position, team)),
  );
  return (
    <BottomSheet visible={open} onClose={onClose} title={t.title} closeLabel={t.close} large>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {thread ? (
          <Tappable
            role="button"
            aria-label={[t.assistant(name), news].filter(Boolean).join(", ")}
            onPress={() => {
              onClose();
              ask(news === null);
            }}
            scaleTo={0.985}
            style={styles.ask}
          >
            <AssistantFace size={52} working={working} />
            <View style={styles.texts}>
              <Text style={styles.askText}>{t.assistant(name)}</Text>
              {news ? <Text style={styles.news}>{news}</Text> : null}
            </View>
            {news ? (
              <ChevronRight size={20} color={colors["subtle-foreground"]} />
            ) : (
              <View style={styles.mic}>
                <AudioLines size={24} color="#ffffff" />
              </View>
            )}
          </Tappable>
        ) : null}
        <View>
          {actions.map(({ key, icon: Icon, title, detail, href, example: open }, i) => (
            <ExampleLock key={key} locked={example && !open}>
              <Tappable
                role="link"
                aria-label={[title, detail].filter(Boolean).join(", ")}
                onPress={() => {
                  onClose();
                  router.push(href);
                }}
                scaleTo={0.985}
                style={[styles.line, i > 0 && styles.separator]}
              >
                <View style={styles.icon}>
                  <Icon size={22} color={colors["primary-strong"]} />
                </View>
                <View style={styles.texts}>
                  <Text style={styles.title}>{title}</Text>
                  {detail ? <Text style={styles.detail}>{detail}</Text> : null}
                </View>
                <ChevronRight size={20} color={colors["subtle-foreground"]} />
              </Tappable>
            </ExampleLock>
          ))}
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1, marginHorizontal: -spacing(1) },
  content: { gap: spacing(3.5), paddingHorizontal: spacing(1), paddingBottom: spacing(1) },
  line: { minHeight: 66, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 10 },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-softer"],
  },
  texts: { flex: 1, gap: 1 },
  title: { fontFamily: font.semibold, fontSize: 17, lineHeight: 22, color: colors.foreground },
  detail: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  ask: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 12,
    borderRadius: 20,
    backgroundColor: colors["primary-softer"],
  },
  mic: {
    width: 50,
    height: 50,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  askText: { fontFamily: font.semibold, fontSize: 18, color: colors.foreground },
  news: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.ink },
});
