import { router, useLocalSearchParams } from "expo-router";
import { Phone } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ActionSubmit } from "@/components/pro/action-kit";
import { CardHeading, FicheButton, FicheCard } from "@/components/pro/fiche-kit";
import { NamedDoor } from "@/components/scene/door-arts";
import { SceneScreen, type SceneBox } from "@/components/scene/scene-screen";
import { fr } from "@/i18n/fr";
import { openTab } from "@/lib/navigation";
import { loadChantierProjects } from "@/lib/project";
import { supabase } from "@/lib/supabase";
import { theme } from "@/ui/theme";

const t = fr.sent;

/** Hauteur visible des portes : assez pour lire le nom de chaque plaque. */
const STRIP = 270;

/**
 * Confirmation de l'envoi (F-11, F-444), comme sur le site (F-356) : la demande tombe dans la porte
 * de chaque artisan, à son nom, puis le rappel demandé et la suite.
 */
export default function Envoyee() {
  const {
    id,
    names = "",
    portes = "",
    count = "1",
    from,
    to,
  } = useLocalSearchParams<{
    id: string;
    names?: string;
    /** Le nom de chaque artisan, un par porte. */
    portes?: string;
    count?: string;
    from?: string;
    to?: string;
  }>();
  // Chantier à plusieurs métiers (ADR 0168) : les métiers pas encore contactés.
  const [others, setOthers] = useState<{ id: string; trade: string }[]>([]);
  const [workOrder, setWorkOrder] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    void (async () => {
      const chantier = await loadChantierProjects(id);
      if (!chantier || chantier.projects.length < 2) return;
      const { data: sent } = await supabase
        .from("requests")
        .select("project_id")
        .in(
          "project_id",
          chantier.projects.map((p) => p.id),
        );
      const contacted = new Set((sent ?? []).map((r) => r.project_id));
      if (!active) return;
      setOthers(chantier.projects.filter((p) => p.id !== id && !contacted.has(p.id)));
      setWorkOrder(chantier.projects.map((p) => p.trade).filter(Boolean));
    })();
    return () => {
      active = false;
    };
  }, [id]);
  const many = Number(count) > 1;
  const doors = portes ? portes.split("|") : [names];
  return (
    <SceneScreen
      back={false}
      logo={false}
      strip={STRIP}
      art={(box) => <Doors names={doors} box={box} />}
      footer={
        <>
          <ActionSubmit label={t.follow} onPress={() => openTab("/chantiers")} />
          <FicheButton label={t.home} variant="secondary" onPress={() => openTab("/accueil")} />
        </>
      }
    >
      <Text role="heading" aria-level={1} style={styles.title}>
        {t.title(names)}
      </Text>
      <Text style={styles.lead}>{t.text(names, many)}</Text>
      <View style={styles.reminder}>
        <View style={styles.reminderHead}>
          <Phone size={17} color={theme.colors.foreground} />
          <Text style={styles.heading}>{t.reminder}</Text>
        </View>
        <Text style={styles.text}>{from && to ? t.callbackRange(from, to) : t.callbackAsap}</Text>
      </View>
      <Text style={styles.muted}>{t.next(many)}</Text>
      {others.length > 0 ? (
        <FicheCard padding={4.5} gap={3}>
          <CardHeading title={t.otherLots.title} />
          <Text style={styles.text}>{t.otherLots.lead}</Text>
          {others.map((p) => (
            <FicheButton
              key={p.id}
              label={t.otherLots.choose(p.trade)}
              variant="secondary"
              onPress={() =>
                router.push({ pathname: "/projet/[id]/artisans", params: { id: p.id } })
              }
            />
          ))}
          {workOrder.length > 1 ? (
            <Text style={styles.muted}>{t.workOrder(workOrder.join(", "))}</Text>
          ) : null}
        </FicheCard>
      ) : null}
    </SceneScreen>
  );
}

/** Une porte par artisan ; la demande tombe dans chacune, l'une après l'autre. */
function Doors({ names, box }: { names: string[]; box: SceneBox }) {
  const width = box.width / names.length;
  return (
    <View style={styles.doors}>
      {names.map((name, i) => (
        <View key={name} style={i > 0 && styles.nextDoor}>
          <NamedDoor
            name={name}
            width={width}
            height={box.height}
            inset={box.inset}
            letter="inside"
            wait={700 + 500 * i}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  doors: { flexDirection: "row" },
  // Le joint entre deux portes.
  nextDoor: { boxShadow: "-1px 0 2px rgba(3, 16, 40, 0.7)" },
  title: {
    fontFamily: theme.font.display,
    fontSize: 30,
    lineHeight: 32,
    letterSpacing: -1.1,
    color: theme.colors.foreground,
  },
  lead: {
    fontFamily: theme.font.regular,
    fontSize: 16,
    lineHeight: 23,
    color: theme.colors.label,
  },
  reminder: {
    gap: 6,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
  },
  reminderHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  heading: { fontFamily: theme.font.semibold, fontSize: 16, color: theme.colors.foreground },
  text: {
    fontFamily: theme.font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: theme.colors.label,
  },
  muted: {
    fontFamily: theme.font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: theme.colors["muted-foreground"],
  },
});
