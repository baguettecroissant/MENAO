"use client";

import {
  ONBOARDING_STEPS,
  guidePosition,
  guideStepPath,
  previousGuideStep,
  type GuideStep,
  type HelpVideoId,
  type OnboardingStep,
  type SubscriptionPaymentMethod,
} from "@menao/core";
import { ArrowLeft, ListChecks } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { HelpVideo } from "@/components/pro/help-video";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { guideKeyFromPath } from "@/lib/artisan/guide-path";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.onboarding;
const g = t.guide;
const bank = fr.pro.signupDemo.bank;

// Vidéo de chaque étape (les documents ont la leur dans « Où trouver ce document ? », la formule,
// le contrat et l'IBAN dans leurs écrans, qui savent où en est l'artisan).
const STEP_VIDEOS: Partial<Record<OnboardingStep, HelpVideoId>> = {
  entreprise: "v02-entreprise",
  metiers: "v03-metiers-zone",
  zone: "v03-metiers-zone",
  charte: "v04-charte",
  profil: "v10-profil",
};

/** Parcours guidé (ADR 0373), transmis par la mise en page tant que le dossier se remplit. */
export type GuideHeader = {
  steps: GuideStep[];
  minutesLeft: number;
  /** Attestations exigées : deux pour un artisan « non soumis » à la décennale, sinon trois. */
  attestations: number;
};

/**
 * En-tête d'une étape du dossier (ADR 0111) : le nom de
 * l'étape et le retour au dossier. Pendant le parcours guidé (ADR 0373) : l'étape précédente,
 * l'avancement « Étape 2 sur 8 », le temps restant et « Mon inscription ».
 */
export function OnboardingHeader({
  actions,
  guide,
  demoMethod,
}: {
  actions?: ReactNode;
  guide?: GuideHeader;
  /** Inscription de démonstration (ADR 0522) : moyen de paiement choisi avec la formule. */
  demoMethod?: SubscriptionPaymentMethod;
}) {
  const pathname = usePathname();
  const attestationCount = guide?.attestations ?? 3;
  const type = useSearchParams().get("type");
  // Chaque étape s'ouvre sur son titre. Il est dans la mise en page : Next, qui ne remonte qu'au
  // début du contenu de la page, le laisserait caché sous la barre du haut.
  useEffect(() => {
    if (!window.location.hash) window.scrollTo({ top: 0 });
  }, [pathname, type]);
  const step = ONBOARDING_STEPS.find((s) => pathname.startsWith(`/pro/onboarding/${s.key}`))?.key;
  const attestations = pathname.startsWith("/pro/onboarding/attestations");
  const guideKey = guide ? guideKeyFromPath(pathname, type) : null;
  const position = guide && guideKey ? guidePosition(guide.steps, guideKey) : null;
  // Fin de l'inscription de démonstration : l'écran a son propre titre.
  if (pathname.startsWith("/pro/onboarding/demonstration")) return null;
  // L'accueil du dossier porte lui-même son avancement et son titre (F-476).
  if (pathname === "/pro/onboarding") return null;
  // La charte à signer se lit partie par partie, avec son propre avancement.
  if (guide && guideKey === "charte" && !guide.steps.find((s) => s.key === "charte")?.done)
    return null;

  // Étapes refaites (lot 47) : titre complet et chapeau, comme les maquettes.
  // Le contrat, dans l'étape « formule » (F-337, ADR 0520), porte son propre titre.
  const page: { title: string; lead?: string } | undefined = pathname.startsWith(
    "/pro/onboarding/formule/contrat",
  )
    ? { title: t.plans.contract.title }
    : demoMethod && pathname.startsWith("/pro/onboarding/formule/reglement")
      ? { title: demoMethod === "carte" ? bank.cardTitle : bank.debitTitle }
      : guideKey === "tarifs"
        ? fr.pro.landing.reveal
        : step
          ? t.stepPages[step]
          : undefined;
  const document = step === "documents" && guideKey && position ? guideKey : null;
  const title = document
    ? t.documents.types[document as keyof typeof t.documents.types]
    : attestations
      ? g.attestations.title(attestationCount)
      : step
        ? (page?.title ?? t.steps[step as OnboardingStep])
        : (page?.title ?? t.dossier.title);
  const previous = guide && guideKey ? previousGuideStep(guide.steps, guideKey) : null;

  const video = step && STEP_VIDEOS[step];
  const heading = <h1 className="text-[2rem] text-balance sm:text-[2.6rem]">{title}</h1>;

  return (
    <div className="flex flex-col gap-2">
      {guide && guideKey && position ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-3">
            <Link
              href={(previous ? guideStepPath(previous) : "/pro/onboarding") as AnyRoute}
              aria-label={g.back}
              className={`flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-strong transition-colors hover:bg-primary-soft/70 ${focusRing}`}
            >
              <ArrowLeft aria-hidden="true" className="size-5" />
            </Link>
            <div
              role="progressbar"
              aria-label={g.progressLabel}
              aria-valuemin={1}
              aria-valuemax={position.total}
              aria-valuenow={position.index}
              className="ob-tape flex min-w-0 flex-1"
            >
              {Array.from({ length: position.total }, (_, i) => (
                <span key={i} data-done={i < position.index || undefined} />
              ))}
            </div>
            <Link
              href="/pro/onboarding"
              className={`inline-flex min-h-touch shrink-0 items-center gap-1.5 rounded-sm text-sm font-semibold text-primary-strong underline-offset-2 hover:underline ${focusRing}`}
            >
              <ListChecks aria-hidden="true" className="size-4" />
              {g.dossier}
            </Link>
          </div>
          <div className="flex flex-wrap justify-between gap-x-4 text-[0.8125rem] font-semibold text-muted-foreground">
            <span>{g.step(position.index, position.total, g.names[guideKey])}</span>
          </div>
        </div>
      ) : (
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
          {step ? (
            // Artisan validé : ses réglages ont leurs pages dans « Mon entreprise » (F-332,
            // ADR 0515) ; ici, l'inscription seulement.
            <Link
              href="/pro/onboarding"
              className={`inline-flex min-h-touch items-center gap-1.5 rounded-sm text-sm font-semibold text-muted-foreground hover:text-foreground ${focusRing}`}
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              {t.dossier.back}
            </Link>
          ) : (
            heading
          )}
          {actions}
        </div>
      )}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
        <div className="flex min-w-0 flex-col gap-2">
          {(step || guideKey) && heading}
          {page?.lead && !document && <p className="text-base text-label">{page.lead}</p>}
        </div>
        {/* Vidéo de l'étape pendant l'inscription (ADR 0349), à côté du titre sur ordinateur. */}
        {video && (
          <div className="w-full max-w-md shrink-0 lg:w-[23.75rem]">
            <HelpVideo id={video} />
          </div>
        )}
      </div>
    </div>
  );
}
