import { useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { ChantierView } from "@/components/chantier/chantier-view";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { loadChantier, type ChantierDetail } from "@/lib/chantiers";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";

/**
 * Vue d'un chantier (F-12), rechargée à chaque retour sur l'écran. `retour` : fin de la signature
 * du PV, du paiement du solde ou de la retenue de garantie, rechargée jusqu'à son enregistrement
 * (webhook).
 */
export default function ChantierScreen() {
  const { id, retour } = useLocalSearchParams<{ id: string; retour?: string }>();
  const load = useCallback(() => loadChantier(id), [id]);
  const waiting = useCallback(
    (d: ChantierDetail | null) =>
      d !== null &&
      ((retour === "reception" && d.c.status === "travaux_termines") ||
        (retour === "paiement" &&
          d.c.status === "receptionne" &&
          d.c.balance_status !== "en_cours") ||
        (retour === "retenue" &&
          d.retention?.mode === "retenue" &&
          d.retention.state === "reclamee" &&
          !d.retention.inProgress)),
    [retour],
  );
  const [detail, reload] = useFocusData(load, waiting, `chantier:${id}`);

  if (detail === undefined) return <FicheSkeleton />;
  if (detail === null) {
    return (
      <FicheScreen title={fr.chantier.fiche.title} onRefresh={reload}>
        <Notice tone="error">{fr.chantier.notFound}</Notice>
      </FicheScreen>
    );
  }
  return <ChantierView detail={detail} retour={retour} onChanged={reload} />;
}
