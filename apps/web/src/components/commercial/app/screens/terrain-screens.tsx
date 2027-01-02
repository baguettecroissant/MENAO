"use client";

import { preparedProgress, skyMoment } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ChevronRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { ShareSheets } from "@/components/commercial/share-sheets";
import { useSearchParams } from "next/navigation";
import { CodeCard } from "@/components/commercial/code-card";
import { DemoWelcome } from "@/components/commercial/demo-welcome";
import { AutoRefresh } from "@/components/commercial/field/auto-refresh";
import { PrepareSignupWizard } from "@/components/commercial/field/prepare-signup";
import { PreparedActions } from "@/components/commercial/field/prepared-actions";
import { EmptyState } from "@/components/empty-state";
import { ListPanel, ListRow, type ListTone } from "@/components/list-kit";
import { GoalStreet } from "@/components/commercial/street/street";
import { Back, H2, Head, ObjRow, Page } from "@/components/commercial/v3/kit";
import { RealObject, type ObjectName } from "@/components/objects/objects";
import { TapeBar } from "@/components/objects/tape-gauge";
import { PageLoading } from "@/components/page-loading";
import { Alert, ButtonLink, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import { formatDay } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

/**
 * Accueil et inscriptions de l'espace commercial, affichés par le navigateur (navigation sans
 * serveur, ADR 0418) : depuis le cache dès le clic, puis avec les données fraîches.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const SIGNUP_TONES: Record<string, ListTone> = {
  brouillon: "neutral",
  en_verification: "primary",
  valide: "success",
  refuse: "danger",
  suspendu: "warning",
  radie: "danger",
};

/**
 * Accueil de l'espace commercial (F-65, ADR 0205) : son code, son lien et son QR code
 * d'inscription, puis les artisans inscrits avec ce code (nom de l'entreprise et étape seulement).
 */
export function CommercialHomeScreen() {
  const t = fr.commercialSpace;
  const { data: view } = useQuery(commercialQuery("accueil"));
  if (!view) return <PageLoading />;
  const { signups } = view;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        {view.figures ? (
          // Démo par lien (ADR 0344) : l'accueil du visiteur, puis l'écran réel.
          <DemoWelcome copilotHref={view.copilotHref} figures={view.figures} now={view.now} />
        ) : (
          <div className="flex flex-col gap-2">
            <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">
              {t.greeting(view.firstName)}
            </h1>
            <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
          </div>
        )}

        {/* Refonte « Nette » (ADR 0260) : le code à gauche, les inscriptions à droite. */}
        <div
          id="mon-code"
          className="grid grid-cols-1 scroll-mt-6 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]"
        >
          <div className="flex min-w-0 flex-col gap-6">
            {!view.hasCommercial ? (
              <Alert tone="info">{t.missing}</Alert>
            ) : !view.active ? (
              <Alert tone="error">{t.suspended}</Alert>
            ) : (
              view.code &&
              view.link &&
              view.qr && <CodeCard code={view.code} link={view.link} qr={view.qr} />
            )}
          </div>
          <div className="flex flex-col gap-4">
            {view.active && (
              <section aria-labelledby="inscriptions" className="flex flex-col gap-3">
                <h2 id="inscriptions" className="text-lg">
                  {t.signups.title}
                </h2>
                {signups.length ? (
                  <ListPanel label={t.signups.listLabel}>
                    {signups.map((s, i) => (
                      <ListRow
                        key={`${s.signed_up_at}-${i}`}
                        title={s.raison_sociale || t.signups.unnamed}
                        detail={[
                          t.signups.since(formatDay(s.signed_up_at)),
                          s.manque.length > 0
                            ? t.signups.missing(
                                s.manque
                                  .map((step) => fr.admin.stalled.steps[step] ?? step)
                                  .join(", "),
                              )
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        status={{
                          text: t.signups.status[s.status] ?? s.status,
                          tone: SIGNUP_TONES[s.status] ?? "neutral",
                        }}
                      />
                    ))}
                  </ListPanel>
                ) : (
                  <EmptyState illustration="documents">{t.signups.empty}</EmptyState>
                )}
              </section>
            )}

            <ButtonLink href="/commercial/guide" variant="outline" className="self-start">
              <BookOpen aria-hidden="true" className="size-4" />
              {t.guide.open}
            </ButtonLink>
          </div>
        </div>
      </div>
    </main>
  );
}

const STEPS = 7;

function Progress({ done }: { done: number }) {
  return (
    <span
      className="block"
      aria-label={fr.commercialField.signups.progressLabel(done, STEPS)}
      role="img"
    >
      <TapeBar percent={(done / STEPS) * 100} />
    </span>
  );
}

/**
 * « Mes inscriptions » (F-195, lot 84, ADR 0395) : les inscriptions préparées et leur avancement
 * (lien envoyé, ouvert, puis les étapes du dossier), avec la relance qui va avec ; puis tous les
 * inscrits avec le code. Relue toutes les 30 secondes (la page du serveur renvoie la vue au cache).
 */
/** Une façon d'inscrire un artisan (ADR 0427) : la première, la plus directe, est mise en avant. */
function HubChoice({
  href,
  object,
  title,
  hint,
  strong = false,
}: {
  href: string;
  object: ObjectName;
  title: string;
  hint: string;
  strong?: boolean;
}) {
  return (
    <Link
      href={href as AnyRoute}
      className={`group flex h-full items-center gap-4 rounded-card p-4 shadow-card focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none sm:gap-5 sm:p-5 ${strong ? "bg-primary text-white" : "bg-surface"}`}
    >
      <RealObject name={object} className="size-16 sm:size-20" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[1.0625rem] leading-snug">{title}</b>
        <span className={`text-[0.84375rem] ${strong ? "text-white" : "text-muted-foreground"}`}>
          {hint}
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-[1.125rem] shrink-0" />
    </Link>
  );
}

export function SignupsScreen() {
  const t = fr.commercialField.signups;
  const hub = fr.commercialField.hub;
  const steps = fr.admin.stalled.steps as Record<string, string>;
  const { data: view } = useQuery(commercialQuery("inscriptions"));
  if (!view) return <PageLoading />;

  return (
    <main className="bg-background">
      <AutoRefresh />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 xl:max-w-app xl:px-10">
        <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{hub.title}</h1>
        {view.active && (
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 xl:gap-4">
            <HubChoice
              href="/commercial/inscrire"
              object="planchette"
              title={hub.choices.together.title}
              hint={hub.choices.together.hint}
              strong
            />
            {view.code && view.link && view.qr && (
              <ShareSheets code={view.code} link={view.link} qr={view.qr} />
            )}
          </div>
        )}
        {!view.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : (
          <div
            className={`grid grid-cols-1 items-start gap-6 xl:gap-8 ${view.rows.length > 0 ? "xl:grid-cols-2" : ""}`}
          >
            {view.rows.length > 0 && (
              <section aria-labelledby="preparees" className="flex min-w-0 flex-col gap-3">
                <h2 id="preparees" className="text-lg">
                  {t.prepared}
                </h2>
                {
                  <ul className="overflow-hidden rounded-card bg-surface shadow-card">
                    {view.rows.map((row) => {
                      const { state } = row;
                      const done =
                        state === "inscrit"
                          ? preparedProgress(row.artisanStatus, row.manque, STEPS)
                          : state === "ouvert"
                            ? 1
                            : 0;
                      const detail =
                        state === "envoye"
                          ? t.states.envoye(row.daysLeft)
                          : state === "ouvert"
                            ? t.states.ouvert
                            : state === "expire"
                              ? t.states.expire
                              : row.artisanStatus === "en_verification"
                                ? t.sent
                                : row.manque.length
                                  ? t.missing(row.manque.map((x) => steps[x] ?? x).join(", "))
                                  : row.artisanStatus === "valide"
                                    ? t.validated
                                    : t.states.inscrit;
                      return (
                        <li
                          key={row.id}
                          className="flex flex-col gap-2.5 border-t border-border px-4 py-3.5 first:border-t-0"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-semibold">{row.companyName ?? row.siret}</span>
                            <span className="text-xs text-muted-foreground">
                              {formatDay(row.createdAt)}
                            </span>
                          </div>
                          <Progress done={done} />
                          <p className="text-[0.8125rem] text-label">{detail}</p>
                          {state !== "inscrit" && (
                            <PreparedActions
                              id={row.id}
                              link={row.link}
                              phone={row.phone}
                              firstName={row.firstName}
                              advisor={view.advisor}
                              expired={state === "expire"}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                }
              </section>
            )}
            <section aria-labelledby="tous" className="flex min-w-0 flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <h2 id="tous" className="text-lg">
                    {t.all}
                  </h2>
                  <p className="text-sm text-muted-foreground">{t.allHint}</p>
                </div>
                {view.all.length > 0 && (
                  <Link
                    href={"/commercial/artisans" as AnyRoute}
                    className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-primary-strong"
                  >
                    {fr.commercialArtisans.seeAll}
                  </Link>
                )}
              </div>
              {view.all.length ? (
                <ul className="overflow-hidden rounded-card bg-surface shadow-card">
                  {view.all.map((s, i) => (
                    <li
                      key={`${s.signed_up_at}-${i}`}
                      className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm first:border-t-0"
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="font-semibold">{s.raison_sociale ?? "—"}</span>
                        {s.manque.length > 0 && (
                          <span className="text-xs text-muted-foreground">
                            {t.missing(s.manque.map((x) => steps[x] ?? x).join(", "))}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 whitespace-nowrap">
                        <StatusBadge tone={s.status === "valide" ? "success" : "neutral"}>
                          {fr.commercialSpace.signups.status[s.status] ?? s.status}
                        </StatusBadge>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState illustration="documents" className="py-6">
                  {fr.commercialSpace.signups.empty}
                </EmptyState>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

/**
 * « Inscrire un artisan » (F-195, lot 84, ADR 0395) : le conseiller prépare, l'artisan finit
 * lui-même avec son lien. Depuis un prospect (`?prospect=`), la recherche part de son SIRET, lu
 * dans la vue de sa fiche : l'assistant attend ce SIRET, qui est sa recherche de départ.
 */
export function PrepareScreen() {
  const t = fr.commercialField.prepare;
  const search = useSearchParams();
  const asked = search.getAll("prospect");
  const prospectParam = asked.length === 1 ? (asked[0] ?? "") : "";
  const { data: view } = useQuery(commercialQuery("inscrire"));
  const { data: day } = useQuery(commercialQuery("journee"));
  const prospectId = UUID.test(prospectParam) && view?.active ? prospectParam : null;
  const { data: prospect } = useQuery({
    ...commercialQuery("prospect", prospectId ?? undefined),
    enabled: prospectId !== null,
  });
  if (!view || (prospectId && !prospect)) return <PageLoading />;
  const initialQuery = prospect?.kind === "prospect" ? (prospect.p.siret ?? "") : "";

  return (
    <Page>
      <Back href="/commercial/prospects" />
      <Head title={t.title} />
      {!view.hasCommercial ? (
        <Alert tone="info">{fr.commercialSpace.missing}</Alert>
      ) : !view.active ? (
        <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
      ) : (
        <div className="cols even">
          <div className="grp">
            <p className="muted">{fr.advisor.field.signup.intro}</p>
            <PrepareSignupWizard
              trades={view.trades}
              advisor={view.advisor}
              initialQuery={initialQuery}
              maxTrades={view.maxTrades}
              now={view.now}
            />
          </div>
          <div>
            <div className="goal">
              <GoalStreet
                done={day?.week?.done ?? 0}
                target={day?.week?.target ?? null}
                moment={skyMoment(new Date(view.now))}
                slim
              />
              <span className="leg">
                <span>
                  <b>{fr.advisor.field.signup.lights}</b>
                  <span>{fr.advisor.field.signup.receives}</span>
                </span>
              </span>
            </div>
            <section className="grp">
              <H2>{t.remoteRulesTitle}</H2>
              <ul className="card pad dots">
                {t.remoteRules.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </section>
            <p className="muted lock">
              <ShieldCheck aria-hidden="true" className="i" />
              <span>{t.legalNote}</span>
            </p>
            <div className="card">
              <ObjRow
                object="chemise"
                title={fr.advisor.tabs.signups}
                text={fr.advisor.field.signup.follow}
                href="/commercial/inscriptions"
              />
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
