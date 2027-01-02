import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { CommercialScreenSwitch } from "@/components/commercial/app/screen-switch";
import { EmployeeProvider } from "@/components/commercial/employee";
import { CommercialDemoBanner, CommercialDemoGuard } from "@/components/commercial/demo-guard";
import {
  BonusCelebration,
  type Celebration,
} from "@/components/commercial/field/bonus-celebration";
import { HomeScreenDetector } from "@/components/commercial/field/home-screen-detector";
import { InstallPrompt } from "@/components/commercial/field/install-prompt";
import { AdvisorProvider, type Advisor } from "@/components/commercial/v3/advisor";
import { Toaster } from "@/components/commercial/v3/kit";
import { LateCount } from "@/components/commercial/v3/late-count";
import { RememberSpace } from "@/components/app-shell/remember-space";
import { QueryProvider } from "@/components/query-provider";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";

// Ajout à l'écran d'accueil (ADR 0211) : icône MENAO qui ouvre l'espace en plein écran.
export const metadata: Metadata = {
  manifest: "/commercial.webmanifest",
  appleWebApp: { capable: true, title: fr.meta.name, statusBarStyle: "default" },
};

/**
 * Espace commercial (F-65, ADR 0205) : code et inscrits, guide terrain, dans la coque. Les écrans
 * qui en ont un s'affichent dans le navigateur, sans redemander la page au serveur (ADR 0418).
 */
export default async function CommercialSpaceLayout({ children }: { children: ReactNode }) {
  const space = await getCommercialSpace();
  // Prime à célébrer, une fois (ADR 0396).
  const { data: celebration } =
    space.active && !space.demo
      ? await space.supabase.rpc("commercial_next_celebration")
      : { data: null };
  // Déjà ouvert depuis l'icône (ADR 0394) : plus d'invitation, sur aucun navigateur.
  const { data: onboarding } =
    space.active && !space.demo && space.commercial
      ? await space.supabase
          .from("commercial_onboarding")
          .select("ecran_installe_le")
          .eq("commercial_id", space.commercial.id)
          .maybeSingle()
      : { data: null };
  const advisor: Advisor = {
    name:
      [space.account.firstName, space.account.lastName].filter(Boolean).join(" ") ||
      space.commercial?.nom ||
      "",
    firstName: space.account.firstName ?? space.commercial?.nom.split(" ")[0] ?? "",
    avatarUrl: space.account.avatarUrl,
    phone: space.phone,
    employee: space.employee,
    lead: space.lead,
    direction: space.direction,
    demo: space.demo,
  };
  // Démo, par lien ou avec son compte (ADR 0344, 0544) : bandeau orange et actions arrêtées avant
  // d'agir.
  return (
    <AppShell
      space="commercial"
      account={space.account}
      topBanner={space.demo ? <CommercialDemoBanner account={space.demoAccount} /> : null}
    >
      <QueryProvider owner={space.demo ? null : `commercial:${space.userId}`}>
        <AdvisorProvider advisor={advisor}>
          <EmployeeProvider employee={space.employee}>
            {space.demo ? (
              <CommercialDemoGuard account={space.demoAccount}>
                <CommercialScreenSwitch>{children}</CommercialScreenSwitch>
              </CommercialDemoGuard>
            ) : (
              <CommercialScreenSwitch>{children}</CommercialScreenSwitch>
            )}
          </EmployeeProvider>
          {space.active && <LateCount />}
          {space.direction && <RememberSpace space="terrain" />}
          <Toaster />
        </AdvisorProvider>
      </QueryProvider>
      {/* Étape « MENAO sur l'écran d'accueil » de « Bien démarrer » (ADR 0394). */}
      {space.active && !space.demo && <HomeScreenDetector done={false} />}
      {space.active && !space.demo && !onboarding?.ecran_installe_le && <InstallPrompt />}
      {celebration && typeof celebration === "object" && "id" in celebration && (
        <BonusCelebration celebration={celebration as unknown as Celebration} />
      )}
    </AppShell>
  );
}
