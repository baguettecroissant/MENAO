"use client";

import { ControlTower } from "@/components/admin/control-tower/tower";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { useAdminView } from "../use-admin-view";

/**
 * Tour de contrôle des demandes (F-221, ADR 0420), affichée par le navigateur (navigation sans
 * serveur, ADR 0419). En changeant de mois, la tour précédente reste affichée, estompée, le temps
 * de lire la nouvelle.
 */
export function TowerScreen() {
  const t = fr.admin.tower;
  const { data, isPlaceholderData } = useAdminView("tour-de-controle");
  if (data === undefined) return <PageLoading inMain />;
  if (data === null) {
    return (
      <div className="flex flex-col gap-6">
        <Alert tone="error">{t.unavailable}</Alert>
      </div>
    );
  }
  return (
    <div className={isPlaceholderData ? "opacity-60 transition-opacity" : undefined}>
      <ControlTower view={data} />
    </div>
  );
}
