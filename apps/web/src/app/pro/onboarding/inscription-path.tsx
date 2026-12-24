import {
  attestationsProgress,
  guideSendSteps,
  guideStepPath,
  nextGuideStep,
  testFillable,
  type GuideStep,
  type GuideStepKey,
} from "@menao/core";
import { ArrowRight, ChevronRight, Eye, Lock, Send, ShieldCheck } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { PencilCheck, PencilFrame } from "@/components/pro/dossier/pencil";
import { GuideBar, GuideBarSpace } from "@/components/pro/guide-bar";
import { HelpVideo } from "@/components/pro/help-video";
import { StandOutCard, type StandOutCardProps } from "@/components/pro/stand-out-card";
import { FillRowButton, TestBanner } from "@/components/pro/test-account";
import { Alert, ButtonLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { OnboardingContext } from "@/lib/artisan/context";
import { guideFromContext, suiteHref } from "@/lib/artisan/guide";
import { SubmitOnboarding } from "./submit-onboarding";

const t = fr.pro.onboarding;
const g = t.guide;
const p = g.path;

/**
 * « Mon inscription » (lot 73, ADR 0376) : un seul parcours jusqu'à la mise en ligne. Une liste
 * dans l'ordre des étapes (faites, prochaine en avant, à venir), un seul compteur, et en bas le
 * même bouton que dans les étapes. Le dossier part à l'équipe tout seul dès la charte, la pièce
 * d'identité et la fiche faites ; « Renvoyer » n'apparaît qu'après un refus ou une demande de
 * compléments.
 */
export function InscriptionPath({
  context,
  standOut,
}: {
  context: OnboardingContext;
  standOut: StandOutCardProps;
}) {
  const { artisan, snapshot, documents, canSubmit } = context;
  const guide = guideFromContext(context);
  const steps = guide.steps;
  const next = nextGuideStep(steps);
  const done = steps.filter((step) => step.done).length;
  const left = steps.length - done;
  const sent = artisan.status === "en_verification";
  // Après la dernière étape de l'envoi : la ligne « Dossier transmis ».
  const lastSendKey = guideSendSteps(steps).at(-1)?.key;
  const attestations = attestationsProgress(snapshot);
  const kbisFromRegistry = documents.some(
    (doc) => doc.type === "kbis" && doc.source === "registre" && doc.status === "valide",
  );
  const editable = artisan.status === "brouillon" || artisan.status === "refuse";
  const companyName = artisan.nom_commercial ?? artisan.raison_sociale;
  // Compte d'essai (lot 82, ADR 0392) : « Remplir » sur chaque ligne à faire, « Tout remplir ».
  const essai = artisan.compte_essai && editable;
  const fillRows = essai
    ? steps
        .filter((step) => !step.done && testFillable(step.key))
        .map((step) => ({ key: step.key, label: p.steps[step.key].title }))
    : [];

  return (
    // Sur ordinateur, une feuille de chaque côté du pli de la chemise (F-348) ; sur téléphone, une
    // seule pile, dans le même ordre qu'avant.
    <div className="flex w-full flex-col gap-5 xl:grid xl:grid-cols-2 xl:items-start xl:gap-x-14">
      <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-5">
        {artisan.status === "refuse" && (
          <Alert tone="error">{t.status.refuse(artisan.refusal_reason)}</Alert>
        )}
        {/* Après un refus ou une demande de compléments, ou pour un dossier déjà prêt : l'artisan
          renvoie lui-même son dossier. */}
        {editable && canSubmit && (
          <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:justify-between">
            <p className="font-semibold">{p.resendTitle}</p>
            <SubmitOnboarding label={p.resend} />
          </section>
        )}

        <div className="ob-on flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
            <b>{p.counter(done, steps.length)}</b>
            {guide.minutesLeft > 0 && (
              <span className="font-semibold text-muted-foreground">
                {p.left(guide.minutesLeft)}
              </span>
            )}
          </div>
          <div
            role="progressbar"
            aria-label={g.progressLabel}
            aria-valuemin={0}
            aria-valuemax={steps.length}
            aria-valuenow={done}
            className="ob-tape flex"
          >
            {steps.map((step, i) => (
              <span key={step.key} data-done={i < done || undefined} />
            ))}
          </div>
        </div>

        {fillRows.length > 0 && <TestBanner rows={fillRows} />}

        <ol className="ob-list ob-clip flex flex-col rounded-card border border-border bg-surface px-4 pt-7 pb-1.5 shadow-card sm:px-6">
          {/* Entreprise, métiers et zone faits à l'inscription : une ligne, pour les modifier. */}
          {!steps.some((step) => step.key === "entreprise") && (
            <li className="border-b border-border">
              <DoneRow
                href="/pro/onboarding/entreprise"
                title={p.company}
                hint={[companyName, kbisFromRegistry ? p.kbisRegistry : null]
                  .filter(Boolean)
                  .join(" · ")}
                action={p.modify}
              />
            </li>
          )}
          {steps.map((step, i) => {
            const texts = p.steps[step.key];
            const title = `${i + 1} · ${texts.title}`;
            const hint =
              step.key === "attestations" && !step.done && attestations.done > 0
                ? p.count(attestations.done, attestations.total)
                : step.done
                  ? texts.done
                  : texts.todo;
            return (
              <li key={step.key} className="border-b border-border last:border-b-0">
                {(() => {
                  const row = step.done ? (
                    <DoneRow
                      href={guideStepPath(step.key)}
                      title={title}
                      hint={hint}
                      action={step.key === "charte" ? p.reread : p.modify}
                    />
                  ) : step.key === next ? (
                    <CurrentRow step={step} index={i + 1} title={texts.title} hint={hint} />
                  ) : (
                    <TodoRow step={step} index={i + 1} title={texts.title} hint={hint} />
                  );
                  return fillRows.some((r) => r.key === step.key) ? (
                    <div className="flex items-center gap-1">
                      <div className="min-w-0 flex-1">{row}</div>
                      <FillRowButton row={step.key} label={texts.title} />
                    </div>
                  ) : (
                    row
                  );
                })()}
                {sent && step.key === lastSendKey && (
                  <p className="ob-sent mb-3 flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold text-success">
                    <Send aria-hidden="true" className="size-4 shrink-0" />
                    {p.sent}
                  </p>
                )}
              </li>
            );
          })}
          <li className="flex items-center gap-3.5 py-3">
            <span className="ob-box text-muted-foreground">
              <Eye aria-hidden="true" className="size-3.5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col text-muted-foreground">
              <span className="font-semibold">{p.online}</span>
              <span className="text-sm">{p.onlineHint}</span>
            </span>
            <Lock aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </li>
        </ol>

        {/* Dossier envoyé : l'espace rempli d'exemples, en attendant la validation (ADR 0184). */}
        {sent && next && (
          <section className="ob-card flex flex-col gap-3 rounded-card border border-example/25 bg-example-soft p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-col gap-1 text-example-strong">
              <h2 className="font-semibold">{fr.pro.examples.onboardingCard.title}</h2>
              <p className="text-sm">{fr.pro.examples.onboardingCard.text}</p>
            </div>
            <Link
              href="/pro/decouvrir/tableau-de-bord"
              className="inline-flex min-h-touch shrink-0 items-center justify-center rounded-pill bg-example px-5 text-[0.9375rem] font-semibold text-primary-foreground hover:bg-example-strong focus-visible:ring-4 focus-visible:ring-example/30 focus-visible:outline-none"
            >
              {fr.pro.examples.onboardingCard.open}
            </Link>
          </section>
        )}

        {/* Tant qu'aucune pièce n'est déposée : la présentation, et comment se faire aider (ADR 0349,
          ADR 0524). */}
        {editable && documents.every((doc) => doc.source === "registre") && (
          <div className="order-1 grid gap-3 sm:grid-cols-2">
            <HelpVideo id="v01-inscription" />
            <HelpVideo id="v16-aide" />
          </div>
        )}
        <p className="ob-on order-1 flex items-start gap-2 px-1 text-sm text-muted-foreground">
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t.dossier.privacy} {t.dossier.nextHint}
        </p>
        <p className="ob-on order-1 flex items-start gap-2 px-1 text-sm font-medium">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-strong" />
          {t.dossier.validation}
        </p>
      </div>

      {/* Facultatif, ouvert et mis en valeur (lot 81, ADR 0391) : rien ici ne retarde l'inscription. */}
      <StandOutCard {...standOut} />

      <div className="order-1 xl:col-span-2">
        <GuideBarSpace />
      </div>
      <GuideBar note={next ? p.barLeft(left) : p.barDone}>
        {next ? (
          <ButtonLink href={suiteHref()} size="lg" block>
            {p.continueWith(g.nextNames[next])}
            <ArrowRight aria-hidden="true" className="size-5" />
          </ButtonLink>
        ) : (
          // Tout est fait de son côté : l'espace rempli d'exemples, en attendant (ADR 0184).
          <ButtonLink href="/pro/decouvrir/tableau-de-bord" size="lg" block>
            {fr.pro.examples.onboardingCard.open}
            <ArrowRight aria-hidden="true" className="size-5" />
          </ButtonLink>
        )}
      </GuideBar>
    </div>
  );
}

function DoneRow({
  href,
  title,
  hint,
  action,
}: {
  href: string;
  title: string;
  hint: string;
  action: string;
}) {
  return (
    <Link
      href={href as Route}
      className={`-mx-2 flex items-center gap-3.5 rounded-input px-2 py-3 hover:bg-background ${focusRing}`}
    >
      <span className="ob-box" data-done="">
        <PencilCheck />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted-foreground">{hint}</span>
      </span>
      <span className="shrink-0 text-sm font-semibold text-primary-strong">{action}</span>
    </Link>
  );
}

function TodoRow({
  step,
  index,
  title,
  hint,
}: {
  step: GuideStep;
  index: number;
  title: string;
  hint: string;
}) {
  return (
    <Link
      href={guideStepPath(step.key) as Route}
      className={`-mx-2 flex items-center gap-3.5 rounded-input px-2 py-3 hover:bg-background ${focusRing}`}
    >
      <span aria-hidden="true" className="ob-box text-muted-foreground">
        {index}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted-foreground">{hint}</span>
      </span>
      <span className="hidden shrink-0 text-xs font-semibold text-muted-foreground sm:block">
        {t.dossier.minutes(Math.ceil(step.seconds / 60))}
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

/** La prochaine étape, mise en avant : c'est elle que le bouton du bas ouvre. */
function CurrentRow({
  step,
  index,
  title,
  hint,
}: {
  step: GuideStep;
  index: number;
  title: string;
  hint: string;
}) {
  return (
    <Link
      href={guideStepPath(step.key satisfies GuideStepKey) as Route}
      aria-current="step"
      className={`ob-next -mx-2 my-2.5 flex items-center gap-3.5 rounded-card px-3 py-3.5 sm:-mx-3 ${focusRing}`}
    >
      <PencilFrame />
      <span aria-hidden="true" className="ob-box">
        {index}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[0.6875rem] font-bold tracking-wider text-primary-strong uppercase">
          {p.current(Math.ceil(step.seconds / 60))}
        </span>
        <span className="text-base font-bold">{title}</span>
        <span className="text-sm text-label">{hint}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary-strong" />
    </Link>
  );
}
