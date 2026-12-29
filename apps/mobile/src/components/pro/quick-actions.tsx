import { teamCan, type TeamPermission } from "@menao/core";
import { router, type Href } from "expo-router";
import {
  CalendarX2,
  Camera,
  ChevronRight,
  FileText,
  ReceiptEuro,
  Share2,
  UserPlus,
  type LucideIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { ExampleLock } from "@/components/examples";
import { AssistantFace, useOpenAgent } from "@/components/pro/agent/agent-bell";
import { fr } from "@/i18n/fr";
import { useAgentAvailable } from "@/lib/agent";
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
 * Bouton central « + » de l'artisan : « Que voulez-vous faire ? » (F-455, ADR 0616), la même liste que
 * sur le site au téléphone. Actions existantes seulement, aucun achat d'abonnement (règle 10).
 */
export function QuickActions({ open, onClose }: { open: boolean; onClose: () => void }) {
  const example = useExamplesActive();
  const position = useTeamPosition();
  const { name } = useAssistant();
  const reachable = useAgentAvailable();
  const ask = useOpenAgent();
  const actions = ACTIONS.filter(({ team }) => !team || !position || teamCan(position, team));
  return (
    <BottomSheet visible={open} onClose={onClose} title={t.title} closeLabel={t.close} large>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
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
                <View style={[styles.icon, i === 0 && styles.lead]}>
                  <Icon
                    size={22}
                    color={i === 0 ? colors["primary-foreground"] : colors["primary-strong"]}
                  />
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
        {reachable ? (
          <Tappable
            role="button"
            onPress={() => {
              onClose();
              ask(false);
            }}
            style={styles.ask}
          >
            <AssistantFace size={34} />
            <Text style={styles.askText}>{t.assistant(name)}</Text>
          </Tappable>
        ) : null}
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
  lead: { backgroundColor: colors.primary },
  texts: { flex: 1, gap: 1 },
  title: { fontFamily: font.semibold, fontSize: 17, lineHeight: 22, color: colors.foreground },
  detail: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  ask: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  askText: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
});
