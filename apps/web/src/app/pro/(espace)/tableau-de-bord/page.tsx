import { upcomingAgenda } from "@menao/core";
import type { Metadata } from "next";
import { DashboardApp } from "@/components/pro/app/dashboard-app";
import { WorkerDashboardView } from "@/components/pro/dashboard-view";
import { fr } from "@/i18n/fr";
import { fetchDashboardData } from "@/lib/artisan/dashboard-data";
import { artisanActivity, requireProSpace } from "@/lib/artisan/space";
import { paymentsOpen } from "@/lib/launch";

export const metadata: Metadata = { title: `${fr.pro.dashboard.title} — MENAO` };

/**
 * Tableau de bord artisan (F-16) : indicateurs, « À faire maintenant » (ADR 0131, comme
 * l'application) et rendez-vous des jours suivants. Mode appli (ADR 0406).
 */
export default async function DashboardPage({ searchParams }: PageProps<"/pro/tableau-de-bord">) {
  const { annee } = await searchParams;
  const {
    supabase,
    firstName,
    avatarUrl,
    visibility,
    status,
    suspensionReason,
    radiationReason,
    documentsToRenew,
    urssafMissing,
    teamPosition,
    company,
    artisanId,
    examplesHiddenAt,
  } = await requireProSpace();
  // Ouvrier (ADR 0241) : ses rendez-vous et ses chantiers, sans montants ni demandes.
  if (teamPosition === "ouvrier") {
    const { chantiers } = await artisanActivity();
    const now = new Date();
    return (
      <WorkerDashboardView
        firstName={firstName}
        company={company}
        appointments={upcomingAgenda(
          chantiers.map((c) => ({
            ...c,
            appointmentAt: c.appointment_at as string | null,
            startAt: c.start_at as string | null,
          })),
          now,
          8,
        ).map(({ kind, at, row }) => ({
          kind,
          chantierId: row.chantier_id,
          startsAt: at,
          title: row.title,
          place: row.adresse || [row.code_postal, row.ville_nom].filter(Boolean).join(" "),
        }))}
        chantiers={chantiers}
      />
    );
  }
  // Chef d'équipe : sans ce qui revient au patron (dossier, paiements en ligne, vitrine, parrainage).
  const onboarding = fr.pro.onboarding;
  const notices = [
    ...(status === "radie" ? [onboarding.status.radie(radiationReason)] : []),
    ...(status === "suspendu"
      ? [
          suspensionReason === "documents_expires"
            ? onboarding.status.suspenduDocuments
            : onboarding.status.suspendu,
        ]
      : []),
  ];
  const info = {
    artisanId,
    teamPosition,
    examplesHiddenAt,
    firstName,
    missingPhoto: !avatarUrl,
    visible: visibility.visible,
    paymentsMissing: visibility.missing.includes("paiements"),
    status,
    documentsToRenew,
    urssafMissing,
    notices,
    paymentsOpen,
  };
  // Mode appli (ADR 0406) : la page n'attend pas ses chiffres, envoyés ensuite au navigateur.
  return (
    <DashboardApp
      space={info}
      now={new Date()}
      year={typeof annee === "string" ? annee : null}
      seed={artisanActivity().then((activity) => fetchDashboardData(supabase, info, activity))}
    />
  );
}
