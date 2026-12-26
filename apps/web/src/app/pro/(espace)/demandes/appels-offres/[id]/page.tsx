import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  artisanPageUrl,
  formatPlanMeasure,
  planPageTypes,
  DEMOLITION_LOT,
  ELECTRICAL_SYMBOLS,
  isWrittenWork,
  joineryParts,
  noteLots,
  planNoteFigures,
  planCheckState,
  planReadingFigures,
  planVerifyPoints,
  planWorksFigures,
  symbolCounts,
  verifyProgress,
  drawingGaps,
  measuredInDrawing,
  traceControl,
  type PlanPage,
  type PlanTrace,
} from "@menao/core";
import {
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  Layers,
  Ruler,
  MessagesSquare,
  TriangleAlert,
} from "lucide-react";
import { CopySnippet } from "@/components/copy-snippet";
import { AddPlanButton, PlanUnread } from "@/components/pro/plan-dossier";
import { PlanFinishes } from "@/components/pro/plan-finishes";
import { PlanMeasure } from "@/components/pro/plan-measure";
import { PlanReleve } from "@/components/pro/plan-releve";
import { GuideBar, GuideFigures, GuidePoints, NextLabel } from "@/components/pro/plan-guide";
import { PlanSymbols } from "@/components/pro/plan-symbols";
import { PlanVerifier, VerifyCard } from "@/components/pro/plan-verify";
import { PlanWorks } from "@/components/pro/plan-works";
import { PlanSteps, type PlanStep } from "@/components/pro/plan-steps";
import { QuantitiesCheck } from "@/components/pro/quantities-check";
import { RereadPlansForm } from "@/components/pro/reread-plans-form";
import { TenderPlansInvite } from "@/components/pro/tender-control";
import { TenderEditor } from "@/components/pro/tender-editor";
import { TenderHeader } from "@/components/pro/tender-header";
import { TenderSettings } from "@/components/pro/tender-settings";
import { NewVersionButton } from "@/components/pro/tender-version";
import { Alert, buttonClasses } from "@/components/ui";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { requireTeamPermission } from "@/lib/artisan/space";
import { getTenderDocuments } from "@/lib/artisan/tender-documents";
import {
  getLinkedDpgf,
  getPlanDossier,
  getTender,
  getTenderPlans,
  getTenderRooms,
  getTenderWorks,
  planFileLinks,
  planPageNames,
  planSymbolPages,
  planSymbols,
  tenderMarks,
} from "@/lib/artisan/tenders";

const t = fr.pro.tenders;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Un appel d'offres (F-136, ADR 0287) : résultat de la lecture du DPGF, postes à chiffrer, export
 * Excel au format de l'architecte et PDF, suivi de l'offre.
 */
export default async function TenderPage({
  params,
  searchParams,
}: PageProps<"/pro/demandes/appels-offres/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const query = (await searchParams) as Record<string, string | undefined>;
  const { supabase, artisanId } = await requireTeamPermission("money");
  const [found, { data: artisan }] = await Promise.all([
    getTender(supabase, id),
    supabase
      .from("artisans")
      .select("assujetti_tva, slug, nom_commercial, raison_sociale")
      .eq("id", artisanId)
      .maybeSingle(),
  ]);
  if (!found) notFound();
  const { tender, lines, editable, replaceable } = found;
  const vatOptions = artisan?.assujetti_tva === false ? [0] : [2000, 1000, 550];
  // Passage en devis (ADR 0289) : le client arrive par la fiche publique, en demande directe.
  const pageUrl = artisan?.slug ? artisanPageUrl(env.NEXT_PUBLIC_SITE_URL, artisan.slug) : null;
  const company = artisan?.nom_commercial ?? artisan?.raison_sociale ?? "";
  const reading = query.lecture;
  // Appel d'offres créé depuis les plans (F-140, ADR 0291) : relevé des pièces.
  const isPlan = tender.source_kind === "plan";
  const readAsTable = (tender.sheet as { reader?: string } | null)?.reader === "table";
  const warningTexts = isPlan ? t.plan.warnings : t.warnings;
  const warnings = (query.alertes ?? "").split(",").filter((w) => warningTexts[w]);
  const [planView, compared, linkedDpgf] = await Promise.all([
    isPlan ? planData(supabase, tender) : null,
    // DPGF de l'architecte (F-387) : plans reliés, ou de quoi en ajouter.
    !isPlan && lines.length > 0 ? comparison(supabase, artisanId, tender.id) : null,
    isPlan ? getLinkedDpgf(supabase, tender.id) : [],
  ]);
  const plan = planView ? { ...planView, ...linesToVerify(lines) } : null;
  const documents =
    lines.length > 0 ? await getTenderDocuments(supabase, id, compared?.plans?.id) : null;
  const written = documents ? { artisanId, documents } : undefined;
  // « Tout est vérifié » seulement si rien ne reste à vérifier ni à compléter (F-269, point 126).
  const check = plan
    ? planCheckState({
        openPoints: plan.points,
        roomsToComplete: plan.roomsToComplete,
        postsToComplete: plan.missing,
      })
    : null;

  // Parcours guidé (maquette du lot 56) : mes pièces, ce qu'il y a à faire, revêtements, mon prix ;
  // par défaut, la plus avancée. Plan de terrain (lot 52) : des ouvrages sans pièces, donc ni
  // « Mes pièces » ni « Revêtements ».
  const asked = query.etape;
  const withRooms = !!plan && plan.rooms.length > 0;
  // Lecture manquée, ou plans sans rien à relever : ne jamais dire « lu » ni « vérifié ».
  const bare =
    !!plan &&
    !withRooms &&
    plan.works.length === 0 &&
    plan.symbols.length === 0 &&
    lines.length === 0;
  const step: PlanStep | null = !plan
    ? null
    : asked === "revetements" && withRooms
      ? "revetements"
      : asked === "ouvrages" || (!withRooms && (asked === "releve" || lines.length === 0))
        ? "ouvrages"
        : asked === "releve" || asked === "mesure" || lines.length === 0
          ? "releve"
          : "dpgf";
  // Métré à la main (F-159 lot 3) : un écran du relevé, sur les photos de plans.
  const measuring = !!plan && asked === "mesure";
  // Vérifier point par point (lot 56, ADR 0343) : un écran à part, sans les étapes.
  const verifying = !!plan && asked === "verifier";
  const base = `/pro/demandes/appels-offres/${tender.id}`;
  const verifyHref = `${base}?etape=verifier`;
  const reachable: PlanStep[] = [
    ...(withRooms ? (["releve"] as const) : []),
    "ouvrages",
    ...(withRooms ? (["revetements"] as const) : []),
    ...(lines.length > 0 ? (["dpgf"] as const) : []),
  ];
  const canMeasure =
    !!plan &&
    plan.files.some((f) => (f.kind === "pdf" ? (f.pages ?? []).some((p) => p.url) : !!f.url));
  const summaryList = plan && (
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
  const summaryCard = plan && (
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
          <RereadPlansForm tenderId={tender.id} label={t.plan.retry} />
          {bare && canMeasure && (
            <Link
              href={`${base}?etape=mesure` as Route}
              className={buttonClasses({ variant: "secondary", block: false })}
            >
              {t.plan.bare.measure}
            </Link>
          )}
        </div>
      )}
    </section>
  );

  // Plan ajouté après coup (F-392) : proposé à la suite des plans déposés.
  const unfinished =
    plan?.dossier && (plan.dossier.unread.length > 0 || plan.dossier.pages.left > 0);
  const addPlan = plan?.dossier && (
    <AddPlanButton tenderId={tender.id} artisanId={artisanId} room={plan.dossier.room} />
  );

  // Symboles comptés (lot 55), affichés comme un lot « Électricité » de l'étape « Ce qu'il y a à
  // faire » (lot 56).
  const electricity =
    plan && plan.symbolPages.length > 0 && plan.symbols.length > 0
      ? {
          count: plan.symbols.length,
          doubt: plan.symbols.some((x) => x.doubt),
          node: (
            <PlanSymbols
              tenderId={tender.id}
              symbols={plan.symbols}
              pages={plan.symbolPages}
              files={plan.files}
              traces={plan.traces}
              hasDpgf={lines.length > 0}
            />
          ),
        }
      : null;

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-4 px-4 py-4 sm:gap-6 sm:px-6 sm:py-10">
        <TenderHeader
          backHref="/pro/demandes/appels-offres"
          name={tender.name}
          clientName={tender.client_name}
          dueOn={tender.due_on}
          status={tender.status}
          sourceKind={tender.source_kind}
          badge={
            check ? (
              // Des pages restent à lire : tout n'est pas vérifié.
              !(check.kind === "ok" && (unfinished || bare)) && (
                <GuidePoints state={check} href={verifying ? undefined : verifyHref} />
              )
            ) : replaceable && lines.length > 0 ? (
              <NewVersionButton />
            ) : null
          }
          actions={
            <>
              {/* « Demander à MENAO » (ADR 0347, 0557) : à chaque étape, plans ou DPGF reçu. */}
              {(plan || (editable && lines.length > 0)) && (
                <Link
                  href={`${base}/demander` as Route}
                  className={`${buttonClasses({ variant: "dark", block: false })} gap-2 max-sm:min-h-11 max-sm:px-4`}
                >
                  <MessagesSquare aria-hidden="true" className="size-4" />
                  <span>
                    {t.plan.chat.open.split(" ")[0]}
                    <span className="max-sm:sr-only">
                      {t.plan.chat.open.slice(t.plan.chat.open.indexOf(" "))}
                    </span>
                  </span>
                </Link>
              )}
              <TenderSettings tender={tender} />
            </>
          }
        />
        {plan && step && !verifying && !bare && (
          <PlanSteps
            tenderId={tender.id}
            current={step}
            reachable={reachable}
            withRooms={withRooms || plan.works.length === 0}
          />
        )}

        {query.dpgf === "ok" && (
          <Alert tone="success">
            {t.plan.created(
              Number(query.lots ?? 0),
              Number(query.postes ?? 0),
              Number(query.manque ?? 0),
            )}
          </Alert>
        )}
        {query.export === "verifier" && <Alert tone="error">{t.plan.exportBlocked}</Alert>}
        {query.export === "echec" && <Alert tone="error">{t.exportFailed}</Alert>}
        {query.plans === "ok" && compared?.plans && <Alert tone="success">{t.control.added}</Alert>}
        {linkedDpgf.length > 0 && !verifying && !measuring && (
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {linkedDpgf.map((d) => (
              <Link
                key={d.id}
                href={`/pro/demandes/appels-offres/${d.id}#controle` as Route}
                className="inline-flex items-center gap-2 text-sm font-semibold text-primary-strong underline-offset-2 hover:underline"
              >
                <FileSpreadsheet aria-hidden="true" className="size-4" />
                {t.control.plansOf(d.name)}
              </Link>
            ))}
          </p>
        )}
        {Number(query.mesures ?? 0) > 0 && (
          <Alert tone="success">{t.plan.measure.saved(Number(query.mesures))}</Alert>
        )}
        {reading === "ok" ? (
          <Alert tone="success">
            {!isPlan
              ? t.importOk(Number(query.postes ?? 0), Number(query.prix ?? 0))
              : Number(query.ouvrages ?? 0) > 0
                ? t.plan.works.readOk(Number(query.ouvrages), Number(query.pieces ?? 0))
                : t.plan.readOk(Number(query.pieces ?? 0))}
            {/* PDF lu comme un tableau (F-393) : le relire avec l'IA s'il est mal découpé. */}
            {readAsTable && (
              <>
                {" "}
                {t.pdfTable}{" "}
                <RereadPlansForm tenderId={tender.id} label={t.rereadPdf} kind="dpgf" link />
              </>
            )}
          </Alert>
        ) : isPlan && (reading === "ajout" || reading === "suite") ? (
          <Alert tone="success">
            {reading === "ajout"
              ? t.plan.dossier.added(Number(query.pieces ?? 0), Number(query.ouvrages ?? 0))
              : t.plan.dossier.rest(Number(query.ouvrages ?? 0))}
            {Number(query.ecarts ?? 0) > 0 && ` ${t.plan.dossier.gaps(Number(query.ecarts))}`}
          </Alert>
        ) : reading ? (
          <Alert tone="error">
            {isPlan
              ? (t.plan.status[reading] ?? t.plan.status.error)
              : (t.importStatus[reading] ?? t.importStatus.error)}
          </Alert>
        ) : null}
        {/* DPGF déposé mais pas lu (F-384) : une nouvelle lecture, sans tout recommencer. */}
        {!isPlan && lines.length === 0 && (
          <div>
            <RereadPlansForm tenderId={tender.id} label={t.reread} kind="dpgf" />
          </div>
        )}
        {/* PDF lu par l'IA : à relire, toujours dit. */}
        {tender.source_kind === "pdf" && lines.length > 0 && !readAsTable && (
          <Alert tone="info">{t.warnings.pdf}</Alert>
        )}
        {!isPlan && lines.length > 0 && Number(query.cctp ?? 0) > 0 && (
          <Alert tone="error">{t.cctp.missed(Number(query.cctp))}</Alert>
        )}
        {warnings.map((w) => (
          <Alert key={w} tone="info">
            {warningTexts[w]}
          </Alert>
        ))}

        {plan && verifying && (
          <PlanVerifier
            tenderId={tender.id}
            points={plan.verifyPoints}
            rooms={plan.rooms}
            works={plan.works}
            files={plan.files}
            traces={plan.traces}
            symbols={plan.symbols}
            symbolPages={plan.symbolPages}
            lotLabels={plan.lotLabels}
            toComplete={plan.roomsToComplete + plan.missing}
            closeHref={`${base}?etape=${withRooms && plan.works.length === 0 ? "releve" : "ouvrages"}`}
            electricityHref={`${base}?etape=ouvrages`}
          />
        )}
        {plan && measuring && (
          <PlanMeasure
            tenderId={tender.id}
            files={plan.files}
            traces={plan.traces}
            rooms={plan.rooms.map((r) => ({ id: r.id, name: r.name }))}
            trades={plan.trades.filter((tr) => tr.code !== DEMOLITION_LOT)}
            saved={plan.marks}
            names={planPageNames(tender.plan_page_labels)}
          />
        )}
        {plan?.dossier &&
          (step === "releve" || step === "ouvrages") &&
          !measuring &&
          !verifying && (
            <PlanUnread
              tenderId={tender.id}
              unread={plan.dossier.unread}
              pages={plan.dossier.pages}
            />
          )}
        {plan && step === (withRooms ? "releve" : "ouvrages") && !measuring && !verifying && (
          <GuideFigures
            rooms={plan.rooms.length}
            areaM2={plan.areaM2}
            works={plan.works.length}
            symbols={plan.symbols.length}
          />
        )}
        {plan && step === "releve" && !measuring && !verifying && (
          <>
            {withRooms ? (
              <PlanReleve
                tenderId={tender.id}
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
        {plan && step === "ouvrages" && !measuring && !verifying && (
          <>
            {plan.works.length === 0 && plan.symbols.length === 0 && (
              <div className="max-w-xl">{summaryCard}</div>
            )}
            {plan.works.length > 0 && (
              <PlanWorks
                tenderId={tender.id}
                works={plan.works}
                trades={plan.trades}
                workTrades={plan.workTrades}
                lotChoices={plan.lotChoices}
                symbolCounts={plan.symbolTotals}
                electricity={electricity}
                backHref={
                  withRooms ? `/pro/demandes/appels-offres/${tender.id}?etape=releve` : undefined
                }
                nextHref={
                  withRooms
                    ? `/pro/demandes/appels-offres/${tender.id}?etape=revetements`
                    : undefined
                }
                measureHref={`/pro/demandes/appels-offres/${tender.id}?etape=mesure`}
                files={plan.files}
                pages={plan.pages}
                addPlan={addPlan}
                summary={summaryCard}
                withViewer={!withRooms}
                hasDpgf={lines.length > 0}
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
                    href={`/pro/demandes/appels-offres/${tender.id}?etape=releve` as Route}
                    className={buttonClasses({ variant: "secondary", block: false })}
                  >
                    {t.plan.guide.backRooms}
                  </Link>
                }
              >
                <Link
                  href={`/pro/demandes/appels-offres/${tender.id}?etape=revetements` as Route}
                  className={buttonClasses({ block: false })}
                >
                  <NextLabel text={t.plan.guide.toFinishes} />
                </Link>
              </GuideBar>
            )}
          </>
        )}
        {plan && step === "revetements" && (
          <PlanFinishes
            tenderId={tender.id}
            rooms={plan.rooms}
            hasDpgf={lines.length > 0}
            compareWith={linkedDpgf[0]?.id}
          />
        )}
        {plan && step === "dpgf" && (
          <TenderEditor
            tenderId={tender.id}
            lines={lines}
            vatRateBp={tender.vat_rate_bp}
            vatOptions={vatOptions}
            sourceKind="plan"
            exportLocked={!tender.quantities_checked_at}
            checkSlot={
              <QuantitiesCheck tenderId={tender.id} checked={!!tender.quantities_checked_at} />
            }
            hasSheet={plan.hasSheet}
            measurable={found.measurable}
            written={written}
          />
        )}
        {lines.length > 0 && !plan && (
          <TenderEditor
            plansSlot={
              compared &&
              !compared.plans && (
                <TenderPlansInvite
                  artisanId={artisanId}
                  tender={{
                    id: tender.id,
                    name: tender.name,
                    client: tender.client_name,
                    due: tender.due_on,
                  }}
                  trades={compared.trades}
                  myTrades={compared.myTrades}
                  readings={compared.readings}
                  blankQuantities={lines.some(
                    (l) =>
                      l.kind === "poste" && l.unit_label && l.architect_quantity_milli === null,
                  )}
                />
              )
            }
            control={
              compared?.plans ? { plans: compared.plans, project: tender.name, company } : undefined
            }
            editable={editable}
            version={replaceable ? { artisanId, last: found.version } : undefined}
            measurable={found.measurable}
            written={written}
            tenderId={tender.id}
            lines={lines}
            vatRateBp={tender.vat_rate_bp}
            vatOptions={vatOptions}
            sourceKind={
              tender.source_kind === "xlsx" || tender.source_kind === "pdf"
                ? tender.source_kind
                : null
            }
          />
        )}

        {lines.length > 0 && (!plan || step === "dpgf") && (
          <details className="group rounded-[1.375rem] border border-border bg-surface shadow-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-lg font-semibold">
              {t.toQuote.title}
              <ChevronDown
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="flex flex-col gap-4 px-5 pb-5">
              <ol className="ml-5 flex list-decimal flex-col gap-1.5 text-sm text-label">
                {t.toQuote.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {pageUrl ? (
                <div className="flex flex-col gap-3">
                  <CopySnippet
                    id="lien-fiche"
                    label={t.toQuote.link}
                    value={pageUrl}
                    copyLabel={t.toQuote.copy}
                    copiedLabel={t.toQuote.copied}
                  />
                  <a
                    href={`mailto:?subject=${encodeURIComponent(t.toQuote.subject(tender.name))}&body=${encodeURIComponent(t.toQuote.body(tender.name, pageUrl, company))}`}
                    className="self-start text-sm font-semibold text-primary-strong underline-offset-2 hover:underline"
                  >
                    {t.toQuote.email}
                  </a>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t.toQuote.noPage}</p>
              )}
            </div>
          </details>
        )}
      </div>
    </main>
  );
}

/** Plans reliés à un DPGF, ou métiers et relevés pour en ajouter (F-387) ; null sans le lien. */
async function comparison(
  supabase: Awaited<ReturnType<typeof requireTeamPermission>>["supabase"],
  artisanId: string,
  tenderId: string,
) {
  const found = await getTenderPlans(supabase, tenderId);
  if (!found || found.plans) return found && { ...found, trades: [], myTrades: [] };
  const [{ data: trades }, { data: mine }] = await Promise.all([
    supabase.from("trades").select("code, label").eq("active", true).order("sort_order"),
    supabase.from("artisan_trades").select("trade_code").eq("artisan_id", artisanId),
  ]);
  return {
    ...found,
    trades: trades ?? [],
    myTrades: (mine ?? []).map((m) => m.trade_code),
  };
}

/** Relevé, plans (liens signés d'une heure) et métiers d'un appel d'offres créé depuis les plans. */
async function planData(
  supabase: Awaited<ReturnType<typeof requireTeamPermission>>["supabase"],
  tender: {
    id: string;
    plan_files: unknown;
    plan_trades: string[];
    plan_lots_idle: string[];
    plan_symbols: unknown;
    plan_symbol_legend: unknown;
    plan_page_labels: unknown;
    plan_checks: unknown;
    plan_counts: unknown;
    plan_scale: string | null;
    plan_pages: unknown;
    plan_levels: unknown;
    plan_traces: unknown;
    plan_marks: unknown;
  },
) {
  const [allRooms, allWorks, dossier, files, { data: trades }] = await Promise.all([
    getTenderRooms(supabase, tender.id),
    getTenderWorks(supabase, tender.id),
    getPlanDossier(supabase, tender),
    planFileLinks(supabase, tender.plan_files, tender.plan_page_labels),
    // Tous les métiers : un ouvrage écrit peut demander un lot qui n'est pas encore coché.
    supabase.from("trades").select("code, label").eq("active", true),
  ]);
  const rooms = allRooms.map((r) => ({ ...r, revision: dossier?.rooms.get(r.id) ?? null }));
  const works = allWorks.map((w) => ({ ...w, revision: dossier?.works.get(w.id) ?? null }));
  const figures = planReadingFigures(
    rooms.map((r) => ({
      areaCm2: r.area_cm2,
      perimeterMm: r.perimeter_mm,
      heightMm: r.height_mm,
      source: r.source,
      uncertain: r.uncertain,
    })),
  );
  // Ouvrages mesurés (F-158) : types de pages reconnus, altitudes lues, origine des quantités.
  const pages = (Array.isArray(tender.plan_pages) ? tender.plan_pages : []) as PlanPage[];
  const levels = (Array.isArray(tender.plan_levels) ? tender.plan_levels : []) as {
    name: string;
    altitudeMm: number;
  }[];
  // Ouvrages écrits sur les plans (F-159 lot 6) : comptés à part des ouvrages mesurés.
  const written = works.filter(isWrittenWork);
  const noted = planNoteFigures(
    written.map((x) => ({ quantityMilli: x.quantity_milli, source: x.source, room: x.room })),
  );
  const writtenLots = noteLots(written.map((x) => ({ trade: x.trade_code, removal: x.removal })));
  const joinery = written.filter((x) => joineryParts(x.name) !== null).length;
  // Type de chaque plan lu et son rôle, existant ou projet (ADR 0340).
  const pageLabels = (Array.isArray(tender.plan_page_labels) ? tender.plan_page_labels : [])
    .filter(
      (p): p is { label: string; role: string } =>
        !!p && typeof p.label === "string" && p.label !== "" && typeof p.role === "string",
    )
    .filter((p, i, all) => all.findIndex((x) => x.label === p.label) === i);
  // Symboles électriques comptés sur les plans (ADR 0336).
  const symbolTotals = symbolCounts(
    planSymbols(tender.plan_symbols).filter((x) => ELECTRICAL_SYMBOLS.includes(x.type)),
  );
  const counted = Object.entries(symbolTotals).map(([kind, c]) => [kind, c?.total ?? 0] as const);
  const symbolDoubt = Object.values(symbolTotals).some((c) => c?.doubt);
  const measured = planWorksFigures(
    works
      .filter((x) => !isWrittenWork(x))
      .map((x) => ({
        quantityMilli: x.quantity_milli,
        source: x.source,
        uncertain: x.uncertain,
      })),
  );
  const tw = t.plan.works;
  // Mesure à l'échelle (F-159, lot 2) : tracés, pièces estimées, écart avec les pièces cotées.
  const traces = (Array.isArray(tender.plan_traces) ? tender.plan_traces : []) as PlanTrace[];
  const percent = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
  const m2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tenth = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
  const toTrace = rooms.map((r) => ({
    name: r.name,
    file: r.file_index,
    page: r.page,
    areaCm2: r.area_cm2,
    source: r.source,
  }));
  const gaps = traceControl(toTrace, traces);
  // Surfaces écrites que le dessin AutoCAD contredit : points à vérifier (F-385).
  const contradicted = drawingGaps(toTrace, traces);
  const control = gaps.map((g) => ({
    name: g.name,
    measured: m2.format(g.areaCm2 / 10_000),
    traced: m2.format(g.tracedCm2 / 10_000),
    gap: `${percent.format(g.gapBp / 100)} %`,
    // Au-delà de 5 %, l'écart est signalé : le contour ou la cote est à regarder.
    wide: Math.abs(g.gapBp) > 500,
  }));
  const controlMean = gaps.length
    ? `${tenth.format(gaps.reduce((sum, g) => sum + Math.abs(g.gapBp), 0) / gaps.length / 100)} %`
    : "";
  // Plans AutoCAD (F-385) : leurs mesures viennent du dessin, sans échelle à caler.
  const drawnPages = traces.filter((x) => x.origin === "dwg");
  const drawnRooms = drawnPages.reduce((sum, x) => sum + x.rooms.length, 0);
  const fromDrawing = toTrace.filter((r) => measuredInDrawing(r, traces)).length;
  const calculated = figures.computed - fromDrawing;
  const widest = traces.reduce((max, x) => Math.max(max, x.spreadBp), 0);
  const anchorCount = traces.reduce((sum, x) => sum + x.anchors.length, 0);
  const ok = { icon: CheckCircle2, tone: "text-success" };
  const warn = { icon: TriangleAlert, tone: "text-warning" };
  const ruler = { icon: Ruler, tone: "text-primary-strong" };
  const summary = [
    works.length && pages.length
      ? {
          ...ok,
          text: tw.summary.pages(
            pages.length,
            planPageTypes(pages)
              .map((type) => tw.pageTypes[type] ?? type)
              .join(", "),
          ),
        }
      : null,
    tender.plan_scale ? { ...ok, text: t.plan.summary.scale(tender.plan_scale) } : null,
    measured.written ? { ...ok, text: tw.summary.written(measured.written) } : null,
    works.length && levels.length
      ? {
          ...ok,
          text: tw.summary.levels(
            levels
              .map((l) => `${l.name.toLowerCase()} ${formatPlanMeasure(l.altitudeMm)}`)
              .join(", "),
          ),
        }
      : null,
    measured.computed ? { ...ruler, text: tw.summary.computed(measured.computed) } : null,
    measured.counted ? { ...ok, text: tw.summary.counted(measured.counted) } : null,
    measured.toCheck ? { ...warn, text: tw.summary.toCheck(measured.toCheck) } : null,
    measured.missing ? { ...warn, text: tw.summary.missing(measured.missing) } : null,
    pageLabels.length
      ? {
          ...ok,
          text: tw.roles.summary(
            pageLabels
              .map((p) => (p.role === "existant" ? tw.roles.existing(p.label) : p.label))
              .join(", "),
          ),
        }
      : null,
    pageLabels.some((p) => p.role === "existant") && pageLabels.some((p) => p.role === "projet")
      ? { ...ok, text: tw.roles.kept }
      : null,
    written.length
      ? { ...ok, text: tw.notes.summary.written(written.length, writtenLots.length) }
      : null,
    joinery ? { ...ok, text: tw.notes.summary.joinery(joinery) } : null,
    noted.fromRooms ? { ...ruler, text: tw.notes.summary.fromRooms(noted.fromRooms) } : null,
    noted.toMeasure ? { ...warn, text: tw.notes.summary.toMeasure(noted.toMeasure) } : null,
    counted.length
      ? {
          ...(symbolDoubt ? warn : ok),
          text: tw.symbols.summary(
            counted.map(([kind, n]) => tw.symbols.kinds[kind]?.(n) ?? `${n} ${kind}`).join(", "),
            symbolDoubt,
          ),
        }
      : null,
    figures.read ? { ...ok, text: t.plan.summary.read(figures.read) } : null,
    drawnRooms ? { ...ruler, text: t.plan.measure.summaryDrawing(drawnRooms, fromDrawing) } : null,
    calculated > 0
      ? {
          icon: Ruler,
          tone: "text-primary-strong",
          text: t.plan.summary.computed(calculated),
        }
      : null,
    traces.length > drawnPages.length
      ? {
          ...ok,
          text: t.plan.measure.summaryScale(anchorCount, tenth.format(widest / 100)),
        }
      : null,
    figures.estimated
      ? {
          icon: Ruler,
          tone: "text-warning",
          text: t.plan.measure.summaryEstimated(figures.estimated),
        }
      : null,
    figures.toCheck ? { ...warn, text: t.plan.summary.toCheck(figures.toCheck) } : null,
    figures.missing ? { ...warn, text: t.plan.summary.missing(figures.missing) } : null,
    dossier?.pages.beyond ? { ...warn, text: t.plan.dossier.beyond(dossier.pages.beyond) } : null,
  ].filter((x): x is { icon: typeof CheckCircle2; tone: string; text: string } => x !== null);
  const counts =
    tender.plan_counts && typeof tender.plan_counts === "object"
      ? (tender.plan_counts as Record<string, number | null>)
      : {};
  const labels = new Map((trades ?? []).map((tr) => [tr.code, tr.label]));
  labels.set(DEMOLITION_LOT, tw.notes.demolition);
  const lot = (code: string) => ({ code, label: labels.get(code) ?? code });
  // Lots à cocher : ceux de l'appel d'offres, puis ceux que les ouvrages écrits demandent.
  // Points à vérifier (lot 56, ADR 0343) : calculés par packages/core, validés en base.
  const verifyPoints = planVerifyPoints({
    rooms: rooms.map((r, i) => ({ ...r, drawnCm2: contradicted[i] ?? null })),
    works,
    symbols: symbolTotals,
    checks:
      tender.plan_checks &&
      typeof tender.plan_checks === "object" &&
      !Array.isArray(tender.plan_checks)
        ? (tender.plan_checks as Record<string, number | null>)
        : {},
    lotOrder: tender.plan_trades,
  });
  const lotChoices = [
    ...new Set([...tender.plan_trades, ...writtenLots, ...tender.plan_lots_idle]),
  ].map((code) => ({
    ...lot(code),
    checked: tender.plan_trades.includes(code),
  }));
  return {
    dossier,
    rooms,
    works,
    traces,
    control,
    controlMean,
    // Mesures déjà prises à la main (F-399), à revoir et corriger sur le plan.
    marks: tenderMarks(tender.plan_marks, rooms, works),
    // Plan métré (F-386) : au moins une pièce, un symbole ou une mesure placés sur un plan.
    hasSheet:
      traces.some((x) => x.rooms.length > 0) ||
      counted.length > 0 ||
      (Array.isArray(tender.plan_marks) && tender.plan_marks.length > 0),
    // Surfaces écrites comparées au dessin AutoCAD, et non à un tracé fait par l'IA.
    controlDrawn: drawnPages.length > 0 && drawnPages.length === traces.length,
    pages,
    files,
    counts,
    summary,
    trades: tender.plan_trades.map(lot),
    // Parcours guidé (lot 56) : surface totale, ouvrages à compléter et points à vérifier.
    areaM2: formatPlanMeasure(
      Math.round(rooms.reduce((sum, r) => sum + (r.area_cm2 ?? 0), 0) / 10),
    ),
    worksMissing: works.filter((w) => w.quantity_milli === null && w.trade_code).length,
    // Pièces avec une mesure à compléter (surface, périmètre ou hauteur), comme le résumé.
    roomsToComplete: figures.missing,
    verifyPoints,
    points: verifyProgress(verifyPoints).open,
    lotLabels: Object.fromEntries(labels),
    symbolTotals: Object.fromEntries(
      Object.entries(symbolTotals).map(([kind, c]) => [kind, c?.total ?? 0]),
    ) as Record<string, number>,
    // Symboles électriques comptés et pages comptées (ADR 0336).
    symbols: planSymbols(tender.plan_symbols).filter((x) => ELECTRICAL_SYMBOLS.includes(x.type)),
    symbolPages: planSymbolPages(tender.plan_symbol_legend),
    // Métiers possibles d'un ouvrage : tous les métiers, sans le lot « Démolition ».
    workTrades: (trades ?? []).map((tr) => ({ code: tr.code, label: tr.label })),
    lotChoices,
  };
}

/** Postes à compléter et quantités tirées d'une photo (DPGF créé depuis les plans). */
function linesToVerify(
  lines: { kind: string; quantity_milli: number | null; quantity_source?: string | null }[],
) {
  const posts = lines.filter((l) => l.kind === "poste");
  return {
    missing: posts.filter((l) => l.quantity_milli === null).length,
    photo: posts.filter((l) => l.quantity_source === "photo").length,
    partial: posts.filter((l) => l.quantity_source === "partiel").length,
  };
}
