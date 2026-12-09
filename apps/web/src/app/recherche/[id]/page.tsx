import { AI_CONFIDENCE_THRESHOLD, parisToday, photosAdvised, storedLotTrades } from "@menao/core";
import { ArrowLeft } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getShellAccount } from "@/lib/client/shell";
import { getArtisanProfile } from "@/lib/project/artisans";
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
  const { data: project } = await supabase
    .from("projects")
    .select(
      "id, description, analyzed_at, ai_confidence, trade_code, lieu_type, room_codes, work_type_codes, surface, budget, parent_project_id, suggested_lots, lot_trades, ville_code_insee, ville_nom, code_postal, adresse, date_mode, date_souhaitee, urgence, urgence_manuelle, preferred_artisan_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (!project) notFound();
  // Lot d'un chantier à plusieurs métiers (ADR 0167) : ses critères sont ceux du chantier.
  if (project.parent_project_id) redirect(`/recherche/${project.parent_project_id}` as Route);

  const [trades, workTypes, rooms, photos, preferred] = await Promise.all([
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
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={back}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex max-w-3xl flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {t.title}
          </h1>
          <p className="text-[0.9375rem] text-label sm:text-base">
            {project.analyzed_at ? t.intro : t.noAnalysis}
          </p>
        </div>
        {directName && <Alert tone="info">{fr.search.results.direct.hint(directName)}</Alert>}
        {lowConfidence && <Alert tone="info">{t.lowConfidence}</Alert>}
        {photosParam === "erreur" && <Alert tone="error">{fr.search.errors.photos}</Alert>}
        <CriteriaReview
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
          directName={directName}
        />
      </div>
    </main>
  );
}
