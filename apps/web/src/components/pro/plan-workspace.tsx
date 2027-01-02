import { DEMOLITION_LOT } from "@menao/core";
import { Layers } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BuildingEntry, PlanBuilding } from "@/components/pro/plan-building";
import { PlanUnread } from "@/components/pro/plan-dossier";
import { PlanFinishes } from "@/components/pro/plan-finishes";
import { GuideBar, GuideFigures, NextLabel } from "@/components/pro/plan-guide";
import { PlanMeasure } from "@/components/pro/plan-measure";
import { PlanReleve } from "@/components/pro/plan-releve";
import { PlanSteps } from "@/components/pro/plan-steps";
import { PlanSymbols } from "@/components/pro/plan-symbols";
import { PlanVerifier, VerifyCard } from "@/components/pro/plan-verify";
import { PlanWorks } from "@/components/pro/plan-works";
import { RereadPlansForm } from "@/components/pro/reread-plans-form";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { planPageNames } from "@/lib/artisan/tenders";
import type { PlanStage, PlanView } from "@/lib/artisan/plan-view";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.tenders;

/**
 * Les écrans d'un appel d'offres tiré de plans (parcours guidé, ADR 0343) : étapes, relevé des
 * pièces, ouvrages, revêtements, mesures, vérification point par point, puis le DPGF. Les mêmes pour
 * un vrai dossier et pour le dossier d'exemple (F-420, ADR 0588).
 */
export function PlanWorkspace({
  tenderId,
  base,
  keep = "",
  plan,
  stage,
  hasDpgf,
  missing,
  pageLabels,
  compareWith,
  addPlan,
  notices,
  dpgf,
}: {
  tenderId: string;
  /** Adresse du dossier. */
  base: string;
  /** Choix de l'exemple gardés d'une étape à l'autre (« &choix=… »). */
  keep?: string;
  plan: PlanView;
  stage: PlanStage;
  hasDpgf: boolean;
  /** Postes du DPGF sans quantité. */
  missing: number;
  pageLabels: unknown;
  /** DPGF de l'architecte relié à ces plans (F-387). */
  compareWith?: string;
  addPlan?: ReactNode;
  /** Messages de la page, sous les étapes. */
  notices?: ReactNode;
  /** Dernière étape : le DPGF à chiffrer. */
  dpgf: ReactNode;
}) {
  const { step, withRooms, bare, measuring, verifying, reachable, canMeasure } = stage;
  // Un outil ouvert occupe tout l'écran de l'étape.
  const working = measuring || verifying || stage.building;
  const to = (etape: string) => `${base}?etape=${etape}${keep}` as AnyRoute;
  const verifyHref = to("verifier");
  const summaryList = (
    <>
      <ul className="flex flex-col gap-2.5 text-sm">
        {plan.summary.map(({ icon: Icon, tone, text }) => (
          <li key={text} className="flex items-start gap-2.5">
            <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${tone}`} />
            <span>{text}</span>
          </li>
        ))}
        {plan.trades.length > 0 && (plan.rooms.length > 0 || plan.works.length === 0) && (
          <li className="flex items-start gap-2.5">
            <Layers aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-strong" />
            <span>
              {t.plan.tradesTitle} : {plan.trades.map((tr) => tr.label).join(", ")}
            </span>
          </li>
        )}
      </ul>
    </>
  );
  const summaryCard = (
    <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card">
      <h2 className="text-lg font-semibold">{bare ? t.plan.bare.title : t.plan.summaryTitle}</h2>
      {bare && (
        <p className="text-sm text-muted-foreground">
          {t.plan.bare.text} {canMeasure && t.plan.bare.orMeasure}
        </p>
      )}
      {summaryList}
      {!withRooms && plan.works.length === 0 && (
        <div className="flex flex-wrap items-start gap-2">
          <RereadPlansForm tenderId={tenderId} label={t.plan.retry} />
          {bare && canMeasure && (
            <Link
              href={to("mesure")}
              className={buttonClasses({ variant: "secondary", block: false })}
            >
              {t.plan.bare.measure}
            </Link>
          )}
        </div>
      )}
    </section>
  );

  // Symboles comptés (lot 55), affichés comme un lot « Électricité » de l'étape « Ce qu'il y a à
  // faire » (lot 56).
  const electricity =
    plan.symbolPages.length > 0 && plan.symbols.length > 0
      ? {
          count: plan.symbols.length,
          doubt: plan.symbols.some((x) => x.doubt),
          node: (
            <PlanSymbols
              tenderId={tenderId}
              symbols={plan.symbols}
              pages={plan.symbolPages}
              files={plan.files}
              traces={plan.traces}
              hasDpgf={hasDpgf}
            />
          ),
        }
      : null;

  return (
    <>
      {step && !verifying && !bare && (
        <PlanSteps
          href={to}
          current={step}
          reachable={reachable}
          withRooms={withRooms || plan.works.length === 0}
        />
      )}

      {notices}
      {verifying && (
        <PlanVerifier
          tenderId={tenderId}
          points={plan.verifyPoints}
          rooms={plan.rooms}
          works={plan.works}
          files={plan.files}
          traces={plan.traces}
          symbols={plan.symbols}
          symbolPages={plan.symbolPages}
          lotLabels={plan.lotLabels}
          toComplete={plan.roomsToComplete + missing}
          closeHref={to(withRooms && plan.works.length === 0 ? "releve" : "ouvrages")}
          electricityHref={to("ouvrages")}
        />
      )}
      {measuring && (
        <PlanMeasure
          tenderId={tenderId}
          files={plan.files}
          traces={plan.traces}
          rooms={plan.rooms.map((r) => ({ id: r.id, name: r.name }))}
          trades={plan.trades.filter((tr) => tr.code !== DEMOLITION_LOT)}
          saved={plan.marks}
          names={planPageNames(pageLabels)}
        />
      )}
      {stage.building && plan.building && (
        <PlanBuilding
          tenderId={tenderId}
          building={plan.building}
          works={plan.works}
          files={plan.files}
          traces={plan.traces}
          marks={plan.marks}
          names={planPageNames(pageLabels)}
        />
      )}
      {plan.dossier && (step === "releve" || step === "ouvrages") && !working && (
        <PlanUnread tenderId={tenderId} unread={plan.dossier.unread} pages={plan.dossier.pages} />
      )}
      {step === (withRooms ? "releve" : "ouvrages") && !working && (
        <GuideFigures
          rooms={plan.rooms.length}
          areaM2={plan.areaM2}
          works={plan.works.length}
          symbols={plan.symbols.length}
        />
      )}
      {step === "releve" && !working && (
        <>
          {withRooms ? (
            <PlanReleve
              tenderId={tenderId}
              rooms={plan.rooms}
              counts={plan.counts}
              files={plan.files}
              traces={plan.traces}
              verifyHref={plan.points > 0 ? verifyHref : undefined}
              hasSheet={plan.hasSheet}
              addPlan={addPlan}
              canMeasure={canMeasure}
              details={
                <>
                  {summaryList}
                  {plan.control.length > 0 && (
                    <section className="flex flex-col gap-2 border-t border-border pt-4">
                      <h3 className="font-semibold">
                        {plan.controlDrawn
                          ? t.plan.measure.controlDrawingTitle
                          : t.plan.measure.controlTitle}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {plan.controlDrawn
                          ? t.plan.measure.controlDrawingLead(plan.control.length)
                          : t.plan.measure.controlLead(plan.control.length)}
                      </p>
                      <ul className="flex flex-col">
                        {plan.control.map((row, i) => (
                          <li
                            key={`${i}-${row.name}`}
                            className="flex items-center justify-between gap-3 border-t border-border py-1.5 text-sm"
                          >
                            <span className="min-w-0 flex-1 truncate">{row.name}</span>
                            <span className="text-muted-foreground tabular-nums">
                              {t.plan.measure.controlRow(row.measured, row.traced)}
                            </span>
                            <b
                              className={`w-14 text-right tabular-nums ${row.wide ? "text-warning" : "text-success"}`}
                            >
                              {row.gap}
                            </b>
                          </li>
                        ))}
                      </ul>
                      <p className="flex items-center justify-between border-t border-border pt-2 text-sm font-semibold">
                        <span>{t.plan.measure.controlMean}</span>
                        <span className="tabular-nums">{plan.controlMean}</span>
                      </p>
                      {!plan.controlDrawn && (
                        <p className="text-sm text-muted-foreground">
                          {t.plan.measure.controlNote}
                        </p>
                      )}
                    </section>
                  )}
                  <p className="border-t border-border pt-4 text-sm text-muted-foreground">
                    {t.plan.responsibility}
                  </p>
                </>
              }
            />
          ) : (
            <div className="max-w-xl">{summaryCard}</div>
          )}
        </>
      )}
      {step === "ouvrages" && !working && (
        <>
          {plan.building && (
            <BuildingEntry building={plan.building} works={plan.works} href={to("batiment")} />
          )}
          {plan.works.length === 0 && plan.symbols.length === 0 && (
            <div className="max-w-xl">{summaryCard}</div>
          )}
          {plan.works.length > 0 && (
            <PlanWorks
              tenderId={tenderId}
              works={plan.works}
              trades={plan.trades}
              workTrades={plan.workTrades}
              lotChoices={plan.lotChoices}
              symbolCounts={plan.symbolTotals}
              electricity={electricity}
              backHref={withRooms ? to("releve") : undefined}
              nextHref={withRooms ? to("revetements") : undefined}
              measureHref={to("mesure")}
              files={plan.files}
              pages={plan.pages}
              addPlan={addPlan}
              summary={summaryCard}
              withViewer={!withRooms}
              hasDpgf={hasDpgf}
              verify={
                plan.verifyPoints.length > 0 && (
                  <VerifyCard
                    points={plan.verifyPoints}
                    lotLabels={plan.lotLabels}
                    href={verifyHref}
                  />
                )
              }
            />
          )}
          {plan.works.length === 0 && electricity?.node}
          {withRooms && plan.works.length === 0 && (
            <GuideBar
              back={
                <Link
                  href={to("releve")}
                  className={buttonClasses({ variant: "secondary", block: false })}
                >
                  {t.plan.guide.backRooms}
                </Link>
              }
            >
              <Link href={to("revetements")} className={buttonClasses({ block: false })}>
                <NextLabel text={t.plan.guide.toFinishes} />
              </Link>
            </GuideBar>
          )}
        </>
      )}
      {step === "revetements" && (
        <PlanFinishes
          tenderId={tenderId}
          rooms={plan.rooms}
          hasDpgf={hasDpgf}
          compareWith={compareWith}
        />
      )}
      {step === "dpgf" && !verifying && dpgf}
    </>
  );
}
