import {
  attestationsProgress,
  guideSendSteps,
  guideStepPath,
  nextGuideStep,
  testFillable,
  type GuideStep,
  type GuideStepKey,
} from "@menao/core";
import {
  ArrowRight,
  Building2,
  Check,
  ChevronRight,
  CreditCard,
  Eye,
  FileCheck2,
  FileText,
  Hammer,
  IdCard,
  Lock,
  MapPin,
  Send,
  ShieldCheck,
  Store,
  Tag,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { HelpVideo } from "@/components/pro/help-video";
import { StandOutCard, type StandOutCardProps } from "@/components/pro/stand-out-card";
import { FillRowButton, TestBanner } from "@/components/pro/test-account";
import { Alert, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { OnboardingContext } from "@/lib/artisan/context";
import { guideFromContext, suiteHref } from "@/lib/artisan/guide";
import { signOut } from "@/lib/auth/actions";
import { SubmitOnboarding } from "./submit-onboarding";

const t = fr.pro.onboarding;
const g = t.guide;
const p = g.path;

const ICONS: Partial<Record<GuideStepKey, LucideIcon>> = {
  entreprise: Building2,
  metiers: Hammer,
  zone: MapPin,
  tarifs: Tag,
  charte: FileCheck2,
  kbis: FileText,
  identite: IdCard,
  profil: Store,
  formule: CreditCard,
  attestations: ShieldCheck,
  paiements: Wallet,
};

/**
 * « Mon inscription » (lot 73, ADR 0376) : un seul parcours jusqu'à la mise en ligne. Une liste
 * dans l'ordre des étapes : faites, celle à faire maintenant en grand et en bleu, puis les
 * suivantes (F-476). Le dossier part à l'équipe tout seul dès la charte, la pièce
 * d'identité et la fiche faites ; « Renvoyer » n'apparaît qu'après un refus ou une demande de
 * compléments.
 */
export function InscriptionPath({
  context,
  standOut,
  plan = null,
}: {
  context: OnboardingContext;
  /** Formule choisie avec les tarifs, pas encore payée (F-507). */
  plan?: { name: string; yearly: boolean } | null;
  standOut: StandOutCardProps;
}) {
  const { artisan, snapshot, documents, canSubmit, demo } = context;
  const guide = guideFromContext(context);
  // Les tarifs se lisent juste après la création du compte : ils ne sont pas une ligne (F-507).
  const steps = guide.steps.filter((step) => step.key !== "tarifs");
  // « Votre entreprise », faite à l'inscription, a sa ligne : elle compte dans l'avancement.
  const companyRow = !steps.some((step) => step.key === "entreprise");
  const total = steps.length + (companyRow ? 1 : 0);
  const next = nextGuideStep(steps);
  const done = steps.filter((step) => step.done).length + (companyRow ? 1 : 0);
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
    <div className="ob-hub flex w-full flex-col gap-6">
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm font-semibold text-label">
          <span>{p.counter(done, total)}</span>
          {guide.minutesLeft > 0 && <span>{p.left(guide.minutesLeft)}</span>}
        </div>
        <div
          role="progressbar"
          aria-label={g.progressLabel}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          className="ob-tape flex"
        >
          {Array.from({ length: total }, (_, i) => (
            <span key={i} data-done={i < done || undefined} />
          ))}
        </div>
      </div>
      <h1 className="text-[2rem] sm:text-[2.75rem]">{p.title}</h1>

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

      {fillRows.length > 0 && <TestBanner rows={fillRows} />}

      <ol className="flex flex-col gap-2.5">
        {/* Entreprise, métiers et zone faits à l'inscription : une ligne, pour les modifier. */}
        {companyRow && (
          <li>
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
        {steps.map((step) => {
          const texts = p.steps[step.key];
          const hint =
            step.key === "attestations" && !step.done && attestations.done > 0
              ? p.count(attestations.done, attestations.total)
              : step.key === "formule" && !step.done && plan
                ? p.steps.formule.picked(plan.name, plan.yearly)
                : step.done
                  ? texts.done
                  : texts.todo;
          return (
            <li key={step.key}>
              {(() => {
                const row = step.done ? (
                  <DoneRow
                    href={guideStepPath(step.key)}
                    title={texts.title}
                    hint={hint}
                    action={step.key === "charte" ? p.reread : p.modify}
                  />
                ) : step.key === next ? (
                  <CurrentRow step={step} title={texts.title} hint={hint} />
                ) : (
                  <TodoRow step={step} title={texts.title} hint={hint} />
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
                <p className="mt-2.5 flex items-center gap-3 rounded-[1.5rem] bg-success-soft px-5 py-3.5 text-sm font-semibold text-success">
                  <Send aria-hidden="true" className="size-4 shrink-0" />
                  {p.sent}
                </p>
              )}
            </li>
          );
        })}
        <li className="flex items-center gap-4 rounded-[1.5rem] border-2 border-dashed border-border-strong/60 px-4 py-3.5 text-muted-foreground">
          <RoundIcon icon={Eye} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold">{p.online}</span>
            <span className="text-sm leading-snug">{p.onlineHint}</span>
          </span>
          <Lock aria-hidden="true" className="size-4 shrink-0" />
        </li>
      </ol>

      {/* Dossier envoyé : l'espace rempli d'exemples, en attendant la validation (ADR 0184). */}
      {(sent || !next) && (
        <section className="flex flex-col gap-3 rounded-[1.75rem] bg-example-soft p-5 sm:flex-row sm:items-center sm:justify-between">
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

      {/* Facultatif, ouvert et mis en valeur (lot 81, ADR 0391) : rien ici ne retarde
          l'inscription. */}
      <StandOutCard {...standOut} />

      {/* Tant qu'aucune pièce n'est déposée : la présentation, et comment se faire aider (ADR 0349,
          ADR 0524). */}
      {editable && documents.every((doc) => doc.source === "registre") && (
        <div className="grid gap-3 sm:grid-cols-2">
          <HelpVideo id="v01-inscription" />
          <HelpVideo id="v16-aide" />
        </div>
      )}
      <p className="flex items-start gap-2 px-1 text-sm text-muted-foreground">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t.dossier.privacy} {t.dossier.nextHint}
      </p>
      <p className="flex items-start gap-2 px-1 text-sm font-medium">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-strong" />
        {t.dossier.validation}
      </p>
      {!demo && (
        <form action={signOut}>
          <button
            type="submit"
            className="min-h-touch px-1 text-sm font-semibold underline-offset-2 hover:underline"
          >
            {fr.mySpace.signOut}
          </button>
        </form>
      )}
    </div>
  );
}

/** Pastille ronde d'une étape : son icône, ou la coche verte une fois faite. */
function RoundIcon({ icon: Icon, done = false }: { icon: LucideIcon; done?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-11 shrink-0 items-center justify-center rounded-full ${
        done ? "bg-success-soft text-success" : "bg-[#f3eee1] text-label"
      }`}
    >
      {done ? <Check className="size-5" strokeWidth={3} /> : <Icon className="size-5" />}
    </span>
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
      className={`flex items-center gap-4 rounded-[1.5rem] px-4 py-2 hover:bg-surface ${focusRing}`}
    >
      <RoundIcon icon={Check} done />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{title}</span>
        <span className="text-sm leading-snug text-muted-foreground">{hint}</span>
      </span>
      <span className="shrink-0 text-sm font-semibold text-primary-strong">{action}</span>
    </Link>
  );
}

function TodoRow({ step, title, hint }: { step: GuideStep; title: string; hint: string }) {
  return (
    <Link
      href={guideStepPath(step.key) as Route}
      className={`ob-sheet flex items-center gap-4 px-4 py-3.5 transition-transform hover:-translate-y-0.5 ${focusRing}`}
    >
      <RoundIcon icon={ICONS[step.key] ?? FileText} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{title}</span>
        <span className="text-sm leading-snug text-muted-foreground">{hint}</span>
      </span>
      <span className="shrink-0 text-[0.8125rem] font-semibold whitespace-nowrap text-muted-foreground">
        {t.dossier.minutes(Math.ceil(step.seconds / 60))}
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

/** L'étape à faire maintenant : une grande carte bleue, qui s'ouvre d'un toucher n'importe où. */
function CurrentRow({ step, title, hint }: { step: GuideStep; title: string; hint: string }) {
  const Icon = ICONS[step.key] ?? FileText;
  return (
    <Link
      href={suiteHref()}
      aria-current="step"
      aria-label={p.continueWith(g.nextNames[step.key])}
      className={`group flex flex-col gap-4 rounded-[1.75rem] bg-primary p-5 text-primary-foreground shadow-[0_1.5rem_2.5rem_-1.25rem_rgb(72_105_246/0.8)] ${focusRing}`}
    >
      <span className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className="flex size-13 shrink-0 items-center justify-center rounded-full bg-white/20"
        >
          <Icon className="size-6" />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[0.8125rem] font-semibold">
            {p.current(Math.ceil(step.seconds / 60))}
          </span>
          <b className="font-display text-[1.375rem] leading-tight tracking-[-0.02em]">{title}</b>
          <span className="text-[0.9375rem] leading-snug">{hint}</span>
        </span>
      </span>
      <span className="flex min-h-13 items-center justify-center gap-2 rounded-full bg-white font-semibold text-primary-strong">
        {g.continue}
        <ArrowRight
          aria-hidden="true"
          className="size-5 transition-transform group-hover:translate-x-1"
        />
      </span>
    </Link>
  );
}
