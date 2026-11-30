"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { PageLoading } from "@/components/page-loading";
import { ProfileHubView } from "@/components/pro/profile-hub-view";
import { fr } from "@/i18n/fr";
import { profileHubQuery } from "@/lib/artisan/profile-hub-queries";

/**
 * « Mon profil » de l'artisan (ADR 0131), affiché par le navigateur (navigation sans serveur,
 * ADR 0413) : depuis le cache dès le clic, puis avec les données fraîches.
 */
export function ProfileScreen() {
  const params = useSearchParams();
  const { data } = useQuery(profileHubQuery);
  if (!data) return <PageLoading />;
  if (data.kind === "unavailable") {
    return (
      <main className="flex-1">
        <p className="mx-auto max-w-3xl px-4 py-10 text-muted-foreground sm:px-6">
          {fr.pro.publicProfile.unavailable}
        </p>
      </main>
    );
  }
  return (
    <ProfileHubView
      shareTab={params.get("onglet") === "parrainage" ? "referral" : "card"}
      hub={data.hub}
    />
  );
}
