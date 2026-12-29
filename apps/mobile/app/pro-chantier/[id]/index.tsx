import { chantierRights, isExampleId } from "@menao/core";
import { useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { ChantierVisitView } from "@/components/pro/chantier-visit-view";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { FollowUpView } from "@/components/pro/follow-up-view";
import { fr } from "@/i18n/fr";
import { loadConversationPreview } from "@/lib/messages";
import { chantierScreenKey, loadArtisanChantierScreen } from "@/lib/pro-chantiers";
import { readScreenPreview } from "@/lib/screen-cache";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";

/**
 * Fiche d'un chantier côté artisan (F-18), simplifiée comme sur le site (F-455, ADR 0616) : jusqu'à
 * l'acompte, le rendez-vous et le devis (`ChantierVisitView`) ; ensuite, le suivi du chantier
 * (F-22, `FollowUpView`). Aucun lien vers le site (règle 10).
 */
export default function ArtisanChantierScreen() {
  const { id, envoye, demarrage, photo } = useLocalSearchParams<{
    id: string;
    envoye?: string;
    demarrage?: string;
    /** « Photo de chantier » du (+) : la prise de vue s'ouvre aussitôt (F-268). */
    photo?: string;
  }>();
  const load = useCallback(() => loadArtisanChantierScreen(id), [id]);
  const [loaded, reload] = useFocusData(load, undefined, chantierScreenKey(id));
  // Non-lus sur « Message » en haut de la fiche, avant l'acompte comme après (ADR 0446).
  const [conversation] = useFocusData(useCallback(() => loadConversationPreview(id), [id]));
  // Place dans l'équipe (ADR 0241) : argent, décisions et attribution selon les droits.
  const rights = chantierRights(useTeamPosition() ?? "patron");

  if (loaded === undefined) {
    return <FicheSkeleton preview={readScreenPreview(chantierScreenKey(id))} />;
  }
  if (loaded === null) {
    return (
      <FicheScreen title={fr.proChantierFiche.title} onRefresh={reload}>
        <Notice tone="error">{fr.proChantiers.notFound}</Notice>
      </FicheScreen>
    );
  }
  const shared = {
    data: loaded.chantier,
    rights,
    example: isExampleId(id),
    openPhoto: photo === "1",
    unread: conversation?.unread ?? 0,
    onChanged: reload,
  };
  return loaded.followUp ? (
    <FollowUpView {...shared} followUp={loaded.followUp} confirmed={demarrage === "confirme"} />
  ) : (
    <ChantierVisitView {...shared} justSent={envoye === "1"} />
  );
}
