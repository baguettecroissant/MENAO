import {
  AI_CONFIDENCE_THRESHOLD,
  analysisHints,
  parisToday,
  photosAdvised,
  requestStepOpen,
  storedLotTrades,
} from "@menao/core";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { mustRead } from "@/lib/supabase/must-read";
import { RequestSteps } from "@/components/project/request-steps";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getShellAccount } from "@/lib/client/shell";
import { getRequestsOpening } from "@/lib/launch";
import { getArtisanProfile } from "@/lib/project/artisans";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import { CriteriaReview, type Criteria } from "./criteria-review";

const t = fr.search.review;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: t.title, robots: { index: false } };

export default async function ProjectReviewPage({
  params,
  searchParams,
}: PageProps<"/recherche/[id]">) {
  const { id } = await params;
  const { photos: photosParam } = await searchParams;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const project = await mustRead(() =>
    supabase
      .from("projects")
      .select(
        "id, description, analyzed_at, ai_analysis, ai_confidence, trade_code, lieu_type, room_codes, work_type_codes, surface, budget, parent_project_id, suggested_lots, lot_trades, ville_code_insee, ville_nom, code_postal, adresse, date_mode, date_souhaitee, urgence, urgence_manuelle, preferred_artisan_id",
      )
      .eq("id", id)
      .maybeSingle(),
  );
  if (!project) notFound();
  // Lot d'un chantier à plusieurs métiers (ADR 0167) : ses critères sont ceux du chantier.
  if (project.parent_project_id) redirect(`/recherche/${project.parent_project_id}` as AnyRoute);

  const [trades, workTypes, rooms, photos, preferred, opening] = await Promise.all([
    supabase.from("trades").select("code, label").eq("active", true).order("sort_order"),
    supabase
      .from("work_types")
      .select("code, label, trade_code")
      .eq("active", true)
      .order("sort_order"),
    supabase.from("rooms").select("code, label").eq("active", true).order("sort_order"),
    supabase
      .from("project_photos")
      .select("id, storage_path")
      .eq("project_id", id)
      .order("sort_order")
      .order("created_at"),
    // Demande directe (ADR 0198, P2-57) : l'artisan choisi est nommé jusqu'à l'envoi.
    project.preferred_artisan_id
      ? getArtisanProfile(supabase, project.preferred_artisan_id)
      : Promise.resolve(null),
    getRequestsOpening(),
  ]);
  const directName = preferred?.display_name ?? null;
  const photoRows = photos.data ?? [];
  const { data: signed } = photoRows.length
    ? await supabase.storage.from("project-photos").createSignedUrls(
        photoRows.map((p) => p.storage_path),
        3600,
      )
    : { data: [] };

  const initial: Criteria = {
    tradeCode: project.trade_code,
    lieuType: project.lieu_type,
    roomCodes: project.room_codes,
    workTypeCodes: project.work_type_codes,
    surface: project.surface,
    budget: project.budget,
    ville: project.ville_code_insee
      ? {
          code: project.ville_code_insee,
          nom: project.ville_nom ?? project.ville_code_insee,
          codePostal: project.code_postal,
          lon: null,
          lat: null,
        }
      : null,
    // Adresse déjà géocodée : les coordonnées restent en base tant qu'elle ne change pas.
    adresse:
      project.adresse && project.ville_code_insee
        ? { label: project.adresse, citycode: project.ville_code_insee, lon: null, lat: null }
        : null,
    dateMode: project.date_mode,
    dateSouhaitee: project.date_souhaitee,
  };

  const lowConfidence =
    project.ai_confidence !== null && project.ai_confidence < AI_CONFIDENCE_THRESHOLD;
  // Espace client : le retour mène à « Démarrer un chantier », sans quitter l'espace (ADR 0044).
  const shell = await getShellAccount();
  const back =
    shell?.account.role === "particulier" ? "/mon-espace/nouvelle-demande" : "/recherche";

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-[73.75rem] flex-col gap-4 px-4 pt-2 pb-6 sm:gap-7 sm:px-6 sm:pt-9 sm:pb-16 xl:px-0">
        <RequestSteps current={2} back={back} />
        <CriteriaReview
          header={
            <>
              <div className="rq-head flex flex-col gap-2 pt-2 sm:pt-0">
                <h1 className="text-[1.875rem] leading-[1.08] font-extrabold sm:text-[2.25rem] lg:text-[2.75rem] lg:leading-[1.05]">
                  {t.title}
                </h1>
                <p className="text-[0.9375rem] leading-normal text-muted-foreground sm:text-[1.0625rem]">
                  {project.analyzed_at ? t.intro : t.noAnalysis}
                </p>
              </div>
              {directName && <Alert tone="info">{fr.search.results.direct.hint(directName)}</Alert>}
              {lowConfidence && <Alert tone="info">{t.lowConfidence}</Alert>}
              {photosParam === "erreur" && <Alert tone="error">{fr.search.errors.photos}</Alert>}
            </>
          }
          projectId={project.id}
          description={project.description}
          analyzedAt={project.analyzed_at}
          initial={initial}
          urgency={{ active: project.urgence, manual: project.urgence_manuelle }}
          trades={trades.data ?? []}
          workTypes={(workTypes.data ?? []).map((w) => ({
            code: w.code,
            label: w.label,
            trade: w.trade_code,
          }))}
          rooms={rooms.data ?? []}
          photos={photoRows.map((p, i) => ({ id: p.id, url: signed?.[i]?.signedUrl ?? null }))}
          suggestedLots={storedLotTrades(project.suggested_lots)}
          lotTrades={project.lot_trades}
          advisePhotos={photosAdvised({
            description: project.description,
            photoCount: photoRows.length,
            workTypeCount: project.work_type_codes.length,
            confidence: project.ai_confidence,
          })}
          today={parisToday()}
          analysis={analysisHints(project.ai_analysis)}
          // Demandes fermées jusqu'à la date d'ouverture (ADR 0387, 0501) : saisie et critères
          // ouverts, le choix des artisans attend (F-271) ; l'envoi reste refusé par la base.
          searchOpen={requestStepOpen("artisans", opening.open)}
          opensAt={opening.opensAt}
          directName={directName}
        />
      </div>
    </main>
  );
}
