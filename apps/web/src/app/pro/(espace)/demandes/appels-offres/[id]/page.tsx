import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { planCheckState } from "@menao/core";
import { FileSpreadsheet, MessagesSquare } from "lucide-react";
import { AddPlanButton } from "@/components/pro/plan-dossier";
import { GuidePoints } from "@/components/pro/plan-guide";
import { PlanWorkspace } from "@/components/pro/plan-workspace";
import { QuantitiesCheck } from "@/components/pro/quantities-check";
import { RereadPlansForm } from "@/components/pro/reread-plans-form";
import { TenderPlansInvite } from "@/components/pro/tender-control";
import { TenderEditor } from "@/components/pro/tender-editor";
import { TenderHeader } from "@/components/pro/tender-header";
import { TenderSettings } from "@/components/pro/tender-settings";
import { NewVersionButton } from "@/components/pro/tender-version";
import { Alert, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { planStage, planView, type PlanTender } from "@/lib/artisan/plan-view";
import { requireTeamPermission } from "@/lib/artisan/space";
import { getTenderDocuments } from "@/lib/artisan/tender-documents";
import {
  getLinkedDpgf,
  getPlanBuilding,
  getPlanDossier,
  getTender,
  getTenderChantier,
  getTenderPlans,
  getTenderRooms,
  getTenderWorks,
  planFileLinks,
} from "@/lib/artisan/tenders";
import type { AnyRoute } from "@/lib/route";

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
      .select("assujetti_tva, nom_commercial, raison_sociale")
      .eq("id", artisanId)
      .maybeSingle(),
  ]);
  if (!found) notFound();
  const { tender, lines, editable, replaceable } = found;
  const vatOptions = artisan?.assujetti_tva === false ? [0] : [2000, 1000, 550];
  const company = artisan?.nom_commercial ?? artisan?.raison_sociale ?? "";
  const reading = query.lecture;
  // Appel d'offres créé depuis les plans (F-140, ADR 0291) : relevé des pièces.
  const isPlan = tender.source_kind === "plan";
  const readAsTable = (tender.sheet as { reader?: string } | null)?.reader === "table";
  const warningTexts = isPlan ? t.plan.warnings : t.warnings;
  const warnings = (query.alertes ?? "").split(",").filter((w) => warningTexts[w]);
  const [read, compared, linkedDpgf, chantierId] = await Promise.all([
    isPlan ? planData(supabase, tender) : null,
    // DPGF de l'architecte (F-387) : plans reliés, ou de quoi en ajouter.
    !isPlan && lines.length > 0 ? comparison(supabase, artisanId, tender.id) : null,
    isPlan ? getLinkedDpgf(supabase, tender.id) : [],
    getTenderChantier(supabase, artisanId, tender.name),
  ]);
  const next = { name: tender.name, status: tender.status, chantierId };
  const plan = read ? { ...read, ...linesToVerify(lines) } : null;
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

  const stage = plan && planStage(plan, lines.length > 0, query.etape);
  const base = `/pro/demandes/appels-offres/${tender.id}`;

  // Plan ajouté après coup (F-392) : proposé à la suite des plans déposés.
  const unfinished =
    plan?.dossier && (plan.dossier.unread.length > 0 || plan.dossier.pages.left > 0);
  const addPlan = plan?.dossier && (
    <AddPlanButton tenderId={tender.id} artisanId={artisanId} room={plan.dossier.room} />
  );

  const notices = (
    <>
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
      {linkedDpgf.length > 0 && !stage?.verifying && !stage?.measuring && (
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          {linkedDpgf.map((d) => (
            <Link
              key={d.id}
              href={`/pro/demandes/appels-offres/${d.id}#controle` as AnyRoute}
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
      {query.etape === "ouvrages" && query.batiment !== undefined && (
        <Alert tone="success">{t.plan.building.saved(Number(query.batiment) || 0)}</Alert>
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
    </>
  );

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
              !(check.kind === "ok" && (unfinished || stage?.bare)) && (
                <GuidePoints
                  state={check}
                  href={stage?.verifying ? undefined : `${base}?etape=verifier`}
                />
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
                  href={`${base}/demander` as AnyRoute}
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
        {plan && stage ? (
          <PlanWorkspace
            tenderId={tender.id}
            base={base}
            plan={plan}
            stage={stage}
            hasDpgf={lines.length > 0}
            missing={plan.missing}
            pageLabels={tender.plan_page_labels}
            compareWith={linkedDpgf[0]?.id}
            addPlan={addPlan}
            notices={notices}
            dpgf={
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
                optionable={found.optionable}
                next={next}
                written={written}
              />
            }
          />
        ) : (
          notices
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
            optionable={found.optionable}
            next={next}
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
  tender: PlanTender & { id: string; plan_files: unknown },
) {
  const [allRooms, allWorks, dossier, files, { data: trades }, building] = await Promise.all([
    getTenderRooms(supabase, tender.id),
    getTenderWorks(supabase, tender.id),
    getPlanDossier(supabase, tender),
    planFileLinks(supabase, tender.plan_files, tender.plan_page_labels),
    supabase.from("trades").select("code, label").eq("active", true),
    getPlanBuilding(supabase, tender.id),
  ]);
  const rooms = allRooms.map((r) => ({ ...r, revision: dossier?.rooms.get(r.id) ?? null }));
  const works = allWorks.map((w) => ({ ...w, revision: dossier?.works.get(w.id) ?? null }));
  return planView({ tender, rooms, works, dossier, files, trades: trades ?? [], building });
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
