import type { CarnetClient } from "@menao/validation";
import type { Href } from "expo-router";
import { HardHat } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ListGroup, ListRow } from "@/components/list-kit";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { loadClientChantiers, type ClientChantier } from "@/lib/pro-clients";
import { theme } from "@/ui/theme";

const t = fr.proClients;
const { colors, font, spacing } = theme;

/** Tous les chantiers d'un client, une ligne chacun (F-491) ; liste indisponible : le dernier. */
export function ClientChantiers({
  client: c,
  onOpen,
}: {
  client: CarnetClient;
  onOpen: (href: Href) => void;
}) {
  const [list, setList] = useState<ClientChantier[] | null | undefined>(undefined);
  // Un seul : son lien est déjà connu.
  const several = c.chantiers > 1;
  useEffect(() => {
    if (!several) return;
    let live = true;
    void loadClientChantiers(c).then((rows) => {
      if (live) setList(rows);
    });
    return () => {
      live = false;
    };
  }, [c, several]);
  if (!c.last_chantier_id) return null;
  if (several && list) {
    return (
      <ListGroup>
        {list.map((chantier) => (
          <ListRow
            key={chantier.id}
            label={[chantier.title, fr.proChantiers.status[chantier.status]].join(", ")}
            onPress={() => onOpen(`/pro-chantier/${chantier.id}`)}
            icon={{ icon: HardHat, tone: "neutral" }}
            title={chantier.title}
            detail={[fr.proChantiers.status[chantier.status], chantier.ville_nom]
              .filter(Boolean)
              .join(" · ")}
          />
        ))}
      </ListGroup>
    );
  }
  return (
    <View style={styles.last}>
      {several && list === null ? <Text style={styles.failed}>{t.chantiersFailed}</Text> : null}
      <FicheButton
        label={several ? t.openChantier : t.openOnlyChantier}
        icon={HardHat}
        variant="secondary"
        tall
        loading={several && list === undefined}
        onPress={() => onOpen(`/pro-chantier/${c.last_chantier_id}`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  last: { gap: spacing(2) },
  failed: {
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
});
