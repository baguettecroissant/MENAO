import { router } from "expo-router";
import { Mail, MessageSquare } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { ClientHelp } from "@/components/client-help";
import { Question } from "@/components/faq-question";
import { AgentHelp } from "@/components/pro/agent/agent-help";
import { ArtisanAssistant } from "@/components/pro/artisan-assistant";
import { CardHeading, FicheButton, FicheCard, FicheScreen } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { useAgent } from "@/lib/agent";
import { useSession } from "@/lib/session";
import { theme } from "@/ui/theme";

const t = fr.help;
const { colors, font, spacing } = theme;

/**
 * « Aide et contact » de l'artisan (ADR 0129), refonte « Nette » (lot 8, maquette « AideApp ») :
 * l'assistante personnelle (F-427, ADR 0595), la carte « Écrire à l'équipe MENAO »
 * (le formulaire de l'appli, et « Mes échanges avec MENAO » ; lot 5, F-332), puis les questions
 * fréquentes dépliables ; sans lien vers le site (CLAUDE.md règle 10).
 */
export default function Aide() {
  const { role } = useSession();
  // Particulier ou visiteur : son aide à lui (questions du site, contact, assistant ; ADR 0361).
  if (role !== "artisan" && role !== "artisan_en_attente") return <ClientHelp />;
  return <ArtisanHelp artisan={role === "artisan"} />;
}

function ArtisanHelp({ artisan }: { artisan: boolean }) {
  // Le formulaire de l'appli (lot 67, ADR 0361) : la réponse arrive dans « Mes échanges ».
  const write = () => router.push("/contact");
  // L'assistante personnelle (F-427) ; tant qu'elle n'est pas en service, l'ancien assistant.
  const agent = useAgent();

  return (
    <FicheScreen title={t.title}>
      {agent.thread ? (
        <AgentHelp agent={agent} />
      ) : artisan && agent.thread === null ? (
        <ArtisanAssistant onWrite={write} />
      ) : null}
      <FicheCard padding={4.5} gap={2.5}>
        <CardHeading title={t.contactTitle} size={16} />
        <Text style={styles.lead}>{t.contactLead}</Text>
        <Text selectable style={styles.email}>
          {t.email}
        </Text>
        <FicheButton label={t.writeTeam} variant="secondary" icon={Mail} onPress={write} />
        <FicheButton
          label={fr.account.rows.exchanges}
          variant="secondary"
          icon={MessageSquare}
          onPress={() => router.push("/echanges")}
        />
      </FicheCard>
      <Text role="heading" style={styles.faqTitle}>
        {t.faqTitle}
      </Text>
      <View style={styles.list}>
        {t.faq.map((item) => (
          <Question key={item.q} question={item.q} answer={item.a} />
        ))}
      </View>
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing(2) },
  lead: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  email: { fontFamily: font.semibold, fontSize: 15, color: colors["primary-strong"] },
  faqTitle: {
    marginTop: spacing(2),
    marginBottom: -spacing(1),
    fontFamily: font.display,
    fontSize: 18,
    letterSpacing: -0.36,
    color: colors.foreground,
  },
});
