import {
  ATTESTATION_TYPES,
  IDENTITY_PIECES,
  type GuideStepKey,
  type RequiredDocumentType,
} from "@menao/core";
import { ArrowRight } from "lucide-react";
import { GuideBar, GuideBarSpace } from "@/components/pro/guide-bar";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { OnboardingContext } from "@/lib/artisan/context";
import { guideAround, guideFromContext, suiteHref } from "@/lib/artisan/guide";
import { DEMO_COMPANY } from "@/lib/artisan/signup-demo-company";
import { SpecimenDocument, SpecimenIdSide } from "./specimen";

const t = fr.pro.signupDemo;
const d = fr.pro.onboarding.documents;
const g = fr.pro.onboarding.guide;
const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const day = (iso: string) => dateFormat.format(new Date(iso));

/** Suite du parcours, dans la barre du bas : la même que sur les vraies étapes. */
function NextBar({ context, step }: { context: OnboardingContext; step: GuideStepKey }) {
  const around = guideAround(guideFromContext(context), step);
  return (
    <>
      <GuideBarSpace />
      <GuideBar
        backHref={around.backHref}
        note={around.next ? g.next(g.nextNames[around.next]) : g.nextEnd}
      >
        <ButtonLink href={suiteHref(step)} size="lg" block>
          {g.continue}
          <ArrowRight aria-hidden="true" className="size-5" />
        </ButtonLink>
      </GuideBar>
    </>
  );
}

function Attestation({
  context,
  type,
}: {
  context: OnboardingContext;
  type: RequiredDocumentType;
}) {
  const doc = context.documents.find((row) => row.type === type);
  return (
    <SpecimenDocument title={type === "kbis" ? t.kbis : d.types[type]}>
      <span>{doc?.assureur ?? DEMO_COMPANY.name}</span>
      {doc?.date_emission && <span>{t.dated(day(doc.date_emission))}</span>}
      {doc?.date_fin && <span>{d.validUntil(day(doc.date_fin))}</span>}
    </SpecimenDocument>
  );
}

/**
 * Kbis ou pièce d'identité remplis, dans l'inscription de démonstration (F-339, ADR 0522) : des
 * papiers tamponnés « SPÉCIMEN » à la place de ce que l'artisan dépose.
 */
export function DemoDocument({
  context,
  step,
}: {
  context: OnboardingContext;
  step: "kbis" | "identite";
}) {
  const i = d.identity;
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      {step === "kbis" ? (
        <Attestation context={context} type="kbis" />
      ) : (
        <>
          <p className="ob-on text-[0.9375rem] text-label">{i.question}</p>
          <ul className="grid grid-cols-3 gap-1.5">
            {IDENTITY_PIECES.map((piece) => (
              <li
                key={piece}
                aria-current={piece === "carte_identite" || undefined}
                className={`flex min-h-11 items-center justify-center rounded-pill border px-1.5 text-center text-[0.8125rem] leading-tight font-bold ${
                  piece === "carte_identite"
                    ? "border-foreground bg-foreground text-surface"
                    : "border-border bg-surface text-label"
                }`}
              >
                {i.pieces[piece]}
              </li>
            ))}
          </ul>
          <SpecimenIdSide title={t.front} />
          <SpecimenIdSide title={t.back} />
        </>
      )}
      <NextBar context={context} step={step} />
    </div>
  );
}

/** Les attestations d'exemple, sur leur écran à trois. */
export function DemoAttestations({ context }: { context: OnboardingContext }) {
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <p className="ob-on leading-relaxed text-label">{g.attestations.lead}</p>
      {ATTESTATION_TYPES.map((type) => (
        <Attestation key={type} context={context} type={type} />
      ))}
      <NextBar context={context} step="attestations" />
    </div>
  );
}
