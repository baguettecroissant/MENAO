import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { requiredAttestationTypes } from "@menao/core";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getOnboardingContext } from "@/lib/artisan/context";
import { guideFromContext } from "@/lib/artisan/guide";
import { signOut } from "@/lib/auth/actions";
import { appTheme } from "@/lib/fonts";
import { OnboardingHeader } from "./onboarding-header";

/**
 * Titre de l'onglet : « Mon inscription ». Une fois l'artisan validé, ces pages renvoient vers
 * « Mon entreprise » (F-332, ADR 0515).
 */
export const metadata: Metadata = { title: `${fr.pro.onboarding.title} — MENAO` };

export default async function OnboardingLayout({ children }: { children: ReactNode }) {
  const context = await getOnboardingContext();
  const { artisan } = context;
  // Parcours guidé (ADR 0373), tant que le dossier se remplit.
  const guide = guideFromContext(context);
  // Artisan validé : ses réglages sont dans « Mon entreprise » (F-332, ADR 0515), chaque page
  // de l'inscription l'y renvoie.
  const signOutButton = (
    <form action={signOut}>
      <button type="submit" className="min-h-touch font-medium underline-offset-2 hover:underline">
        {fr.mySpace.signOut}
      </button>
    </form>
  );
  const content = (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
      {/* useSearchParams (document ouvert) : limite de Suspense demandée par Next. */}
      <Suspense>
        <OnboardingHeader
          actions={signOutButton}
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
      {children}
    </main>
  );

  return (
    // Inscription de l'artisan (ADR 0034) : coque de l'Espace Pro, sans le site vitrine.
    <div className={`${appTheme} flex min-h-dvh flex-col bg-background`}>
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link href="/pro/onboarding" aria-label={fr.pro.onboarding.title} className="rounded-md">
            <Logo />
          </Link>
          <span className="rounded-chip bg-primary-soft px-2 py-1 text-xs font-medium text-primary-strong">
            {fr.nav.pro}
          </span>
          {artisan.compte_essai && (
            <span className="rounded-chip bg-violet-soft px-2 py-1 text-xs font-bold text-violet">
              {fr.pro.onboarding.dossier.essai.badge}
            </span>
          )}
        </div>
      </header>
      {content}
    </div>
  );
}
