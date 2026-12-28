import { router, useLocalSearchParams } from "expo-router";
import { Check } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { ArtisanProfileScreen } from "@/components/artisan-profile";
import { ActionSubmit } from "@/components/pro/action-kit";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { loadNeedSummary, type NeedSummary } from "@/lib/project";
import { loadArtisanPage, type ArtisanPage } from "@/lib/requests";
import { LinkText, Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.profile;
const { colors, font } = theme;

/**
 * Fiche d'un artisan proposé pour le projet (F-10), comme sur le site (lot 48, ADR 0317) : son mur,
 * sa fiche, puis sa porte avec « Votre projet ». Le bouton le coche dans la liste des artisans
 * trouvés ; un lien lui envoie la demande à lui seul.
 */
export default function ArtisanFiche() {
  const { id, artisanId, canRequest, root } = useLocalSearchParams<{
    id: string;
    artisanId: string;
    canRequest?: string;
    /** Projet de la liste ouverte, si l'artisan y figure pour un autre métier (ADR 0170). */
    root?: string;
  }>();
  const [loaded, setLoaded] = useState<
    { page: ArtisanPage | null; project: NeedSummary | null } | undefined
  >(undefined);

  useEffect(() => {
    let active = true;
    Promise.all([loadArtisanPage(artisanId), loadNeedSummary(id)]).then(([page, project]) => {
      if (active) setLoaded({ page, project });
    });
    return () => {
      active = false;
    };
  }, [artisanId, id]);

  if (loaded === undefined) return <FicheSkeleton />;
  const { page, project } = loaded;
  if (page === null) {
    return (
      <FicheScreen>
        <Notice tone="error">{t.notFound}</Notice>
      </FicheScreen>
    );
  }
  if (canRequest !== "1") {
    return <ArtisanProfileScreen page={page} tradeCode={project?.tradeCode} />;
  }
  const line = [project?.tradeLabel, project?.city].filter(Boolean).join(" · ");
  return (
    <ArtisanProfileScreen
      page={page}
      tradeCode={project?.tradeCode}
      door={
        <>
          <Text role="heading" style={styles.title}>
            {t.projectTitle}
          </Text>
          {line ? <Text style={styles.line}>{line}</Text> : null}
          <LinkText
            label={t.requestOnly}
            onPress={() =>
              router.push({ pathname: "/projet/[id]/envoyer", params: { id, artisans: artisanId } })
            }
          />
        </>
      }
      footer={
        <ActionSubmit
          label={t.select}
          variant="dark"
          icon={Check}
          footnote={t.selectHint}
          onPress={() =>
            router.dismissTo({
              pathname: "/projet/[id]/artisans",
              params: { id: root ?? id, choisi: artisanId, ...(root ? { lot: id } : {}) },
            })
          }
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  line: { fontFamily: font.regular, fontSize: 16, lineHeight: 22, color: colors.label },
});
