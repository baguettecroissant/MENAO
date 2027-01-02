import type { Metadata } from "next";
import { Fragment, Suspense, type ReactNode } from "react";
import { requiredAttestationTypes } from "@menao/core";
import { helpStateSchema } from "@menao/validation";
import Link from "next/link";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { Logo } from "@/components/brand/logo";
import { DossierDesk } from "@/components/pro/dossier/desk";
import { SignupHelp } from "@/components/pro/help/signup-help";
import { SignupDemoBanner } from "@/components/pro/signup-demo/demo-banner";
import { SignupDemoGuard } from "@/components/pro/signup-demo/demo-guard";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getOnboardingContext } from "@/lib/artisan/context";
import { guideFromContext } from "@/lib/artisan/guide";
import { appTheme } from "@/lib/fonts";
import { OnboardingHeader } from "./onboarding-header";

/**
 * Titre de l'onglet : « Mon inscription ». Une fois l'artisan validé, ces pages renvoient vers
 * « Mon entreprise » (F-332, ADR 0515).
 */
export const metadata: Metadata = { title: `${fr.pro.onboarding.title} — MENAO` };

export default async function OnboardingLayout({ children }: { children: ReactNode }) {
  const context = await getOnboardingContext();
  const { artisan, demo } = context;
  // Parcours guidé (ADR 0373), tant que le dossier se remplit.
  const guide = guideFromContext(context);
  // « Besoin d'aide ? » (ADR 0521) : la demande en cours et les créneaux libres.
  const { data: help } = await context.supabase.rpc("my_help");
  const helpState = helpStateSchema.safeParse(help);
  // Artisan validé : ses réglages sont dans « Mon entreprise » (F-332, ADR 0515), chaque page
  // de l'inscription l'y renvoie.
  const signOutButton = (
    <SignOutForm>
      <button type="submit" className="min-h-touch font-medium underline-offset-2 hover:underline">
        {fr.mySpace.signOut}
      </button>
    </SignOutForm>
  );
  const content = (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 pt-5 pb-8 sm:px-8 sm:pt-7 sm:pb-12">
      {/* useSearchParams (document ouvert) : limite de Suspense demandée par Next. */}
      <Suspense>
        <OnboardingHeader
          actions={demo ? undefined : signOutButton}
          demoMethod={demo?.method}
          guide={
            guide.active
              ? {
                  steps: guide.steps,
                  minutesLeft: guide.minutesLeft,
                  attestations: requiredAttestationTypes(context.snapshot).length,
                }
              : undefined
          }
        />
      </Suspense>
      {artisan.status === "brouillon" && artisan.refusal_reason && (
        <Alert tone="error">{fr.pro.onboarding.status.complement(artisan.refusal_reason)}</Alert>
      )}
      {demo ? (
        // Étape remplie avec l'exemple (ADR 0522) : les champs repartent des nouvelles valeurs.
        <>
          <Fragment key={demo.filled.join(".")}>{children}</Fragment>
          <div aria-hidden="true" className="h-14" />
        </>
      ) : (
        children
      )}
    </main>
  );

  return (
    // Inscription de l'artisan (ADR 0034) : la suite de la porte bleue (F-476).
    <div
      className={`${appTheme} group/inscription ob-page flex min-h-lvh flex-col ${
        demo ? "[--demo-bar:2.5rem]" : ""
      }`}
    >
      <DossierDesk />
      {demo && (
        <div className="sticky top-0 z-40">
          <SignupDemoBanner />
        </div>
      )}
      {/* À l'heure de la visio, sa carte s'affiche sous la barre : la page descend d'autant. */}
      <header className="ob-bar has-data-visio:mb-[11.5rem]">
        <div className="relative mx-auto flex h-16 max-w-6xl items-center gap-3 px-5 sm:px-8 xl:h-22">
          <Link href="/pro/onboarding" aria-label={fr.pro.onboarding.title} className="rounded-md">
            <Logo />
          </Link>
          <span className="ob-mark rounded-chip bg-primary-soft px-2 py-1 text-xs font-medium text-primary-strong max-sm:hidden">
            {fr.nav.pro}
          </span>
          {artisan.compte_essai && (
            <span className="rounded-chip bg-violet-soft px-2 py-1 text-xs font-bold text-violet">
              {fr.pro.onboarding.dossier.essai.badge}
            </span>
          )}
          {/* Logiciel seul (F-515) : ses outils restent ouverts pendant qu'il finit son dossier. */}
          {artisan.logiciel && (
            <Link
              href="/pro/tableau-de-bord"
              className="text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
            >
              {fr.pro.software.backToSpace}
            </Link>
          )}
          {/* useSearchParams (`?type=`, `?aide=`) : limite de Suspense demandée par Next. */}
          <Suspense>
            <SignupHelp initial={helpState.success ? helpState.data : null} demo={demo !== null} />
          </Suspense>
        </div>
      </header>
      <div className="ob-leaf flex flex-col">{content}</div>
      {demo && (
        <Suspense>
          <SignupDemoGuard filled={demo.filled} />
        </Suspense>
      )}
    </div>
  );
}
