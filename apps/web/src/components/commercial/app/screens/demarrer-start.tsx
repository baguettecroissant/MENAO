"use client";

import {
  COMMERCIAL_STEP_GROUPS,
  FORMATION_MODULES,
  SIMULATOR_PASS_SCORE,
  urssafStatus,
  type CommercialStep,
  type CommercialStepGroup,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound, useRouter, useSearchParams } from "next/navigation";
import { Fragment, useEffect, type ReactNode } from "react";
import type { ScreenProps } from "@/components/app/screens";
import { DocumentUpload } from "@/components/commercial/field/document-upload";
import { QuizRunner } from "@/components/commercial/field/quiz-runner";
import { ReadyCelebration } from "@/components/commercial/field/ready-celebration";
import { RsacForm } from "@/components/commercial/field/rsac-form";
import { DayLeaf, PencilBox, RealObject, type ObjectName } from "@/components/objects/objects";
import { TapeBar } from "@/components/objects/tape-gauge";
import { PageLoading } from "@/components/page-loading";
import { Alert, ButtonLink, Card } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import type { CommercialViews } from "@/lib/commercial/views";
import { frenchSpacing } from "@/lib/site/typography";
import { formatDay } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

/**
 * « Bien démarrer » et ses modules de formation, affichés par le navigateur (navigation sans
 * serveur, ADR 0418) : mêmes écrans que les anciennes pages, lus depuis le cache.
 */

const t = fr.commercialField.start;
/** Formation d'équipe des 4 et 5 janvier 2027 : la carte disparaît ensuite. */
const TRAINING_FIRST_DAY = "2027-01-04";
const TRAINING_LAST_DAY = "2027-01-05";
const s = t.steps;

type StartView = Extract<CommercialViews["demarrer"], { kind: "ok" }>;
type OnboardingView = StartView["view"];
type Links = StartView["links"];
type FormationTitles = StartView["formation"];

const GROUP_OBJECTS: Record<CommercialStepGroup, ObjectName> = {
  statut: "planchette",
  telephone: "telephone",
  formation: "carnet",
  prospect: "casque",
};

function ViewLink({ href, label }: { href: string | null; label: string }) {
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-sm font-semibold whitespace-nowrap text-primary-strong hover:underline"
    >
      {label}
    </a>
  );
}

function ActionLink({ href, label, primary }: { href: string; label: string; primary: boolean }) {
  return (
    <ButtonLink href={href as AnyRoute} variant={primary ? "primary" : "secondary"} size="sm">
      {label}
    </ButtonLink>
  );
}

/** Une étape : son état, ce qu'il reste à faire et l'action qui la fait avancer. */
function stepContent(
  step: CommercialStep,
  view: OnboardingView,
  links: Links,
  formation: FormationTitles,
  next: boolean,
): { title: string; detail: string; action: ReactNode; below?: ReactNode } {
  const { state, today } = view;
  switch (step.key) {
    case "contrat":
      return {
        title: s.contrat.title,
        detail: state.contrat_signe_le
          ? s.contrat.done(formatDay(state.contrat_signe_le))
          : state.contrat_depose_le
            ? s.contrat.deposited(formatDay(state.contrat_depose_le))
            : s.contrat.todo,
        action: (
          <div className="flex items-center gap-3">
            <ViewLink href={links.contrat} label={s.contrat.view} />
            {!state.contrat_signe_le && !state.contrat_depose_le && (
              <DocumentUpload kind="contrat" label={s.contrat.action} primary={next} />
            )}
          </div>
        ),
      };
    case "rsac":
      return {
        title: s.rsac.title,
        detail: state.rsac_numero ? s.rsac.done(state.rsac_numero, state.rsac_greffe) : s.rsac.todo,
        action: state.rsac_numero ? (
          <RsacForm numero={state.rsac_numero} greffe={state.rsac_greffe} />
        ) : null,
        below: state.rsac_numero ? undefined : <RsacForm numero={null} greffe={null} />,
      };
    case "urssaf": {
      const u = urssafStatus(state.urssaf_deposee_le, today);
      const until = u.expiresOn ? formatDay(u.expiresOn) : "";
      return {
        title: s.urssaf.title,
        detail:
          u.state === "manquante"
            ? s.urssaf.todo
            : u.state === "valide"
              ? s.urssaf.valid(until)
              : u.state === "bientot"
                ? s.urssaf.soon(until)
                : s.urssaf.expired(until),
        action: (
          <div className="flex items-center gap-3">
            <ViewLink href={links.urssaf} label={s.urssaf.view} />
            {u.state !== "valide" && (
              <DocumentUpload
                kind="urssaf"
                label={u.state === "manquante" ? s.urssaf.action : s.urssaf.renew}
                primary={next || u.state !== "manquante"}
              />
            )}
          </div>
        ),
      };
    }
    case "rib":
      return {
        title: s.rib.title,
        detail: state.rib_depose_le ? s.rib.done(formatDay(state.rib_depose_le)) : s.rib.todo,
        action: (
          <div className="flex items-center gap-3">
            <ViewLink href={links.rib} label={s.rib.view} />
            <DocumentUpload
              kind="rib"
              label={state.rib_depose_le ? s.rib.replace : s.rib.action}
              primary={next}
            />
          </div>
        ),
      };
    case "facturation":
      return {
        title: s.facturation.title,
        detail: step.done ? s.facturation.done : s.facturation.todo,
        action: (
          <ActionLink
            href="/commercial/facturation"
            label={step.done ? s.facturation.edit : s.facturation.action}
            primary={next && !step.done}
          />
        ),
      };
    case "ecran":
      return {
        title: s.ecran.title,
        detail: state.ecran_installe_le
          ? s.ecran.done(formatDay(state.ecran_installe_le))
          : s.ecran.todo,
        action: null,
        below: state.ecran_installe_le ? undefined : (
          <details className="text-sm text-label">
            <summary className="cursor-pointer font-semibold text-primary-strong">
              {s.ecran.action}
            </summary>
            <p className="mt-2">{t.homeScreenHelp}</p>
          </details>
        ),
      };
    case "rappels":
      return {
        title: s.rappels.title,
        detail: step.done ? s.rappels.done : s.rappels.todo,
        action: step.done ? null : (
          <ActionLink href="/commercial/notifications" label={s.rappels.action} primary={next} />
        ),
      };
    case "simulateur": {
      const best = step.score;
      return {
        title: s.simulateur.title,
        detail: step.done
          ? s.simulateur.done(best ?? 0)
          : best !== null
            ? s.simulateur.tried(best, SIMULATOR_PASS_SCORE)
            : s.simulateur.todo(SIMULATOR_PASS_SCORE),
        action: step.done ? null : (
          <ActionLink
            href="/commercial/guide/entrainement"
            label={s.simulateur.action}
            primary={next}
          />
        ),
      };
    }
    case "premier_prospect":
      return {
        title: s.premier_prospect.title,
        detail: step.done ? s.premier_prospect.done : s.premier_prospect.todo,
        action: step.done ? null : (
          <ActionLink
            href="/commercial/prospects"
            label={s.premier_prospect.action}
            primary={next}
          />
        ),
      };
    default: {
      const key = step.key.replace("module_", "");
      const index = FORMATION_MODULES.findIndex((m) => m === key);
      const content = formation[index];
      const href = `/commercial/demarrer/formation/${key}`;
      return {
        title: `${index + 1} · ${content?.title ?? key}`,
        detail: step.done
          ? s.module.done(step.score ?? 0)
          : step.score !== null
            ? s.module.tried(step.score)
            : s.module.todo(content?.minutes ?? 5),
        action: (
          <ActionLink
            href={href}
            label={
              step.done ? s.module.review : step.score !== null ? s.module.retry : s.module.start
            }
            primary={next}
          />
        ),
      };
    }
  }
}

/**
 * « Bien démarrer » des conseillers (F-194, lot 83, ADR 0394) : page d'arrivée tant que le badge
 * « Prêt pour le terrain » n'est pas obtenu, puis le rappel des pièces à tenir à jour. Les
 * étapes viennent de @menao/core (commercialOnboardingSteps) ; rien n'y est imposé ni bloqué.
 */
export function StartScreen() {
  const router = useRouter();
  const arrival = useSearchParams().get("arrivee") === "1";
  const { data } = useQuery(commercialQuery("demarrer"));
  // À la connexion : la page du serveur renvoie déjà vers « Aujourd'hui » ; même règle ici.
  const goToday = arrival && data?.kind === "ok" && data.goToday;
  useEffect(() => {
    if (goToday) router.replace("/commercial/journee" as AnyRoute);
  }, [goToday, router]);
  if (!data || goToday) return <PageLoading />;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        {data.kind === "missing" ? (
          <Alert tone="info">{fr.commercialSpace.missing}</Alert>
        ) : data.kind === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : data.kind === "unavailable" ? (
          <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
        ) : (
          <StartContent data={data} />
        )}
      </div>
    </main>
  );
}

function StartContent({ data }: { data: StartView }) {
  const employee = data.view.raw.emploi === "salarie";
  const { view, links, formation, firstName } = data;
  return (
    <>
      {data.celebrate && (
        <ReadyCelebration
          firstName={firstName}
          score={view.raw.bestTraining ?? 0}
          code={data.code}
        />
      )}
      <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
        <div className="flex max-w-3xl flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">
            {view.ready ? t.titleReady : t.title(firstName)}
          </h1>
          <p className="text-[0.9375rem] text-label sm:text-base">
            {frenchSpacing(view.ready ? (employee ? t.introReadyEmployee : t.introReady) : t.intro)}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 xl:w-96">
          <p className="flex justify-between text-sm">
            <span className="font-semibold">
              {t.progress(view.progress.done, view.progress.total)}
            </span>
            <span className="text-muted-foreground">
              {Math.round((view.progress.done / view.progress.total) * 100)} %
            </span>
          </p>
          <span
            role="progressbar"
            aria-label={t.progress(view.progress.done, view.progress.total)}
            aria-valuemin={0}
            aria-valuemax={view.progress.total}
            aria-valuenow={view.progress.done}
          >
            <TapeBar percent={(view.progress.done / view.progress.total) * 100} />
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] 3xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div
          className={`grid min-w-0 grid-cols-1 items-start gap-5 3xl:grid-cols-2 ${employee ? "3xl:grid-rows-[auto_1fr]" : ""}`}
        >
          {COMMERCIAL_STEP_GROUPS.map((group) => {
            const steps = view.steps.filter((x) => x.group === group);
            // Salarié : pas de pièces d'indépendant (ADR 0645).
            if (steps.length === 0) return null;
            return (
              <section
                key={group}
                aria-labelledby={`groupe-${group}`}
                className={`overflow-hidden rounded-card bg-surface shadow-card ${employee && group === "formation" ? "3xl:row-span-2" : ""}`}
              >
                <div className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
                  <RealObject name={GROUP_OBJECTS[group]} className="size-12" />
                  <h2 id={`groupe-${group}`} className="flex-1 text-[1.1875rem] font-semibold">
                    {t.groups[group]}
                  </h2>
                  <span className="text-sm font-semibold text-muted-foreground">
                    {t.groupCount(steps.filter((x) => x.done).length, steps.length)}
                  </span>
                </div>
                <ul>
                  {steps.map((step) => {
                    const next = view.progress.next === step.key;
                    const c = stepContent(step, view, links, formation, next);
                    return (
                      <li
                        key={step.key}
                        id={step.key}
                        className={`flex flex-col gap-3 border-t border-border px-4 py-3.5 sm:px-5 ${next ? "bg-primary-softer" : ""}`}
                      >
                        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
                          <PencilBox state={step.done ? "fait" : next ? "next" : "todo"} />
                          <span className="flex min-w-48 flex-1 flex-col">
                            <span className="text-[0.9375rem] font-semibold">{c.title}</span>
                            <span className="text-[0.8125rem] text-muted-foreground">
                              {c.detail}
                            </span>
                          </span>
                          {c.action}
                        </div>
                        {c.below && <div className="pl-9.5">{c.below}</div>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>

        <aside className="flex flex-col gap-4">
          {view.today <= TRAINING_LAST_DAY && (
            <section className="flex items-start gap-4 rounded-card bg-surface p-5 shadow-card">
              <DayLeaf iso={`${TRAINING_FIRST_DAY}T12:00:00Z`} className="w-16" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <p className="text-sm font-semibold text-label">{t.training.title}</p>
                <p className="font-display text-xl leading-tight font-bold tracking-tight">
                  {t.training.dates}
                </p>
                <p className="text-sm text-label">{t.training.text}</p>
              </div>
            </section>
          )}
          <section className="flex items-start gap-4 rounded-card bg-surface p-5 shadow-card">
            {/* La cocarde se colore une fois le badge gagné. */}
            <RealObject
              name="cocarde"
              className={`h-20 w-16 ${view.ready ? "" : "opacity-45 grayscale"}`}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <h2 className="text-lg font-semibold">
                {view.ready ? t.badge.earned : t.badge.title}
              </h2>
              <p className="text-sm text-label">
                {(employee ? t.badge.textEmployee : t.badge.text)(SIMULATOR_PASS_SCORE)}
              </p>
            </div>
          </section>
          <Link
            href={"/commercial/aide" as AnyRoute}
            className="group flex items-center gap-4 rounded-card bg-surface p-4 shadow-card transition-shadow hover:shadow-[0_8px_24px_rgb(17_23_40/0.08)] sm:px-5"
          >
            <RealObject name="lettre" className="size-12" />
            <span className="flex flex-1 flex-col">
              <span className="text-sm font-semibold">{t.contact.title}</span>
              <span className="text-[0.8125rem] text-label">{t.contact.text}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
          </Link>
        </aside>
      </div>
    </>
  );
}

const f = fr.commercialField.formation;

/** Texte avec `**gras**`. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text
        .split("**")
        .map((part, i) =>
          i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>,
        )}
    </>
  );
}

/**
 * Un module de formation des conseillers (F-194, ADR 0394) : la leçon, le lien vers la rubrique du
 * guide, puis le quiz. Les bonnes réponses restent sur le serveur (la vue n'envoie que les
 * questions).
 */
export function FormationScreen({ params }: ScreenProps) {
  const key = params.slug ?? "";
  const { data: content } = useQuery(commercialQuery("formation", key));
  if (!content) return <PageLoading />;
  if (content.kind === "absent") notFound();

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={"/commercial/demarrer" as AnyRoute}
            className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            {f.back}
          </Link>
          <span className="text-sm font-semibold text-muted-foreground">
            {f.module(content.n, FORMATION_MODULES.length)}
          </span>
        </div>
        <div className="flex items-center gap-5">
          <h1 className="min-w-0 flex-1 text-[1.75rem] leading-tight font-medium tracking-tight sm:text-[2.25rem]">
            {content.title}
          </h1>
          <RealObject name="carnet" className="size-24 max-sm:hidden!" />
        </div>
        <Card className="flex flex-col gap-3">
          <ol className="flex flex-col gap-3">
            {content.lesson.map((line, i) => (
              <li key={line} className="flex gap-3 text-[0.9375rem] leading-relaxed">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-bold text-surface">
                  {i + 1}
                </span>
                <span>
                  <Rich text={line} />
                </span>
              </li>
            ))}
          </ol>
          <Link
            href={`/commercial/guide/${content.guideSlug}` as AnyRoute}
            className="inline-flex items-center gap-2 self-start text-sm font-semibold text-primary-strong hover:underline"
          >
            <BookOpen aria-hidden="true" className="size-4" />
            {f.readGuide}
          </Link>
        </Card>
        {!content.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : (
          <Card>
            <QuizRunner module={content.key} questions={content.questions} />
          </Card>
        )}
      </div>
    </main>
  );
}
