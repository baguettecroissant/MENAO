"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { PublicProfileScreen } from "@/components/artisan-profile/public-profile-screen";
import { PageLoading } from "@/components/page-loading";
import { GradeScreen } from "@/components/pro/grade/grade-screen";
import { ReviewsScreen } from "@/components/pro/reviews-screen";
import { SectionTabs } from "@/components/pro/section-tabs";
import { SharePanel } from "@/components/pro/share-panel";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  gradeQuery,
  reviewsQuery,
  shareQuery,
  storefrontProfileQuery,
} from "@/lib/artisan/menu-queries";

/**
 * Écrans de la rubrique « Ma vitrine » (ADR 0188), affichés par le navigateur (navigation sans
 * serveur, ADR 0414) : les onglets et le contenu viennent du cache, sans attendre le serveur.
 */
function StorefrontFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <SectionTabs section="vitrine" />
      {children}
    </>
  );
}

/** « Ma fiche publique » (F-10) : la fiche telle que la voient les particuliers, et les conseils. */
export function StorefrontProfileScreen() {
  const { data } = useQuery(storefrontProfileQuery);
  if (!data) {
    return (
      <StorefrontFrame>
        <PageLoading />
      </StorefrontFrame>
    );
  }
  if (data.kind === "unavailable") {
    return (
      <StorefrontFrame>
        <main className="flex-1">
          <p className="mx-auto max-w-3xl px-4 py-10 text-muted-foreground sm:px-6">
            {fr.pro.publicProfile.unavailable}
          </p>
        </main>
      </StorefrontFrame>
    );
  }
  return (
    <StorefrontFrame>
      <PublicProfileScreen
        profile={data.profile}
        avatar={data.avatar}
        photos={data.photos}
        reviews={data.reviews}
        tips={data.tips}
        strength={data.strength}
        structurallyVisible={data.structurallyVisible}
        availability={data.availability}
        publicHref={data.publicHref}
      />
    </StorefrontFrame>
  );
}

/** « Mes avis » (F-28) : score détaillé et avis reçus ; le filtre change sur place (?filtre=…). */
export function ReviewsListScreen() {
  const params = useSearchParams();
  const { data } = useQuery(reviewsQuery);
  const filtre = params.get("filtre");
  return (
    <StorefrontFrame>
      {data ? (
        <ReviewsScreen
          {...data}
          filter={filtre === "sans-reponse" || filtre === "note-basse" ? filtre : "tous"}
        />
      ) : (
        <PageLoading />
      )}
    </StorefrontFrame>
  );
}

/** « Mon grade MENAO » (F-24) : progression, objectifs, badges et récompense du niveau 5. */
export function GradeProgressScreen() {
  const { data } = useQuery(gradeQuery);
  if (!data) {
    return (
      <StorefrontFrame>
        <PageLoading />
      </StorefrontFrame>
    );
  }
  if (data.kind === "error") {
    return (
      <StorefrontFrame>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
          <Alert tone="error">{fr.pro.grade.error}</Alert>
        </main>
      </StorefrontFrame>
    );
  }
  return (
    <StorefrontFrame>
      <GradeScreen grade={data.grade} delivery={data.delivery} />
    </StorefrontFrame>
  );
}

/**
 * « Partager » (lot 104, ADR 0447) : carte de visite, cartes à imprimer, fiche sur internet et
 * parrainage. `#parrainage` (anciens liens de « Mon profil ») met le parrainage en avant.
 */
export function ShareScreen() {
  const { data } = useQuery(shareQuery);
  const params = useSearchParams();
  if (!data) {
    return (
      <StorefrontFrame>
        <PageLoading />
      </StorefrontFrame>
    );
  }
  if (data.kind === "unavailable") {
    return (
      <StorefrontFrame>
        <main className="flex-1">
          <p className="mx-auto max-w-3xl px-4 py-10 text-muted-foreground sm:px-6">
            {fr.pro.publicProfile.unavailable}
          </p>
        </main>
      </StorefrontFrame>
    );
  }
  return (
    <StorefrontFrame>
      <SharePanel
        publicHidden={data.publicHidden}
        card={data.card}
        printedCard={data.printedCard}
        referral={data.referral}
        webPresence={data.webPresence}
        focus={params.get("onglet") === "parrainage" ? "referral" : "card"}
      />
    </StorefrontFrame>
  );
}
