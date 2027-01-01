import { useLocalSearchParams } from "expo-router";
import { BoardScreen } from "@/components/pro/agent/board-screen";

/**
 * « C'est prêt » (F-483, ADR 0644), ou la journée de l'assistante (`?vue=journal`, notification
 * « Voir ou arrêter »), ou ce que son appel laisse à valider (`?vue=pret`, F-510). L'adresse ne choisit que la vue : jamais un message, ni un accord.
 */
export default function Prepare() {
  const { vue, chantier } = useLocalSearchParams<{ vue?: string; chantier?: string }>();
  const start = vue === "journal" || vue === "pret" ? vue : "pile";
  // Déjà ouverte sur la pile, une notification peut demander le journal : tout repart de là.
  return <BoardScreen key={start} start={start} chantierId={chantier} />;
}
