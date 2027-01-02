import { roleFromAppMetadata } from "@menao/core";
import { artisanSelectionSchema, lotSelectionSchema } from "@menao/validation";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ProjectSummaryBand, ProjectSummaryCard } from "@/components/project/project-summary-card";
import { SelectedArtisansCard } from "@/components/project/selected-artisans-card";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { matchArtisans, publicUrl } from "@/lib/project/artisans";
import { getChantierProjects } from "@/lib/project/chantier";
import { joinNames } from "@/lib/project/names";
import { getProjectSummary } from "@/lib/project/summary";
import { createClient } from "@/lib/supabase/server";
import { oauthProviders } from "@/lib/auth/oauth";
import {
  continueWithProviderForRequest,
  signInForRequest,
  signUpForRequest,
} from "@/lib/project/request-actions";
import type { AnyRoute } from "@/lib/route";
import { AccountStep } from "./account-step";
import { RequestForm } from "./request-form";

const t = fr.search.request;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: fr.search.profile.request, robots: { index: false } };

/** Envoi de la demande (F-11), précédé si besoin de la création du compte (F-08). */
export default async function SendRequestPage({
  params,
  searchParams,
}: PageProps<"/recherche/[id]/envoyer">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const requested = ([] as string[]).concat(sp.artisan ?? []);
  // Chantier à plusieurs métiers (ADR 0170) : artisans des autres métiers, envoyés en même temps.
  const lotValues = ([] as string[]).concat(sp.lot ?? []);
  const lotSelection = lotSelectionSchema.safeParse(lotValues);
  const selection =
    requested.length === 0 && lotValues.length > 0
      ? { success: true as const, data: [] as string[] }
      : artisanSelectionSchema.safeParse(requested);
  if (!selection.success || !lotSelection.success)
    redirect(`/recherche/${id}/artisans` as AnyRoute);
  const lotIds = lotSelection.data.map((lot) => lot.projectId);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) redirect("/");
  const anonymous = Boolean(auth.claims.is_anonymous);

  // Retour du lien de confirmation : le projet de la session anonyme passe au compte.
  let transferFailed = false;
  if (typeof sp.transfert === "string" && !anonymous) {
    const { error } = await supabase.rpc("claim_project", { p_token: sp.transfert });
    transferFailed = Boolean(error);
  }

  const { data: project } = await supabase
    .from("projects")
    .select("id, status, summary, description, ville_nom, trade_code, preferred_artisan_id")
    .eq("id", id)
    .maybeSingle();
  if (!project) {
    if (transferFailed) {
      return (
        <main className="mx-auto w-full max-w-xl px-4 py-16">
          <Alert tone="error">{t.transferError}</Alert>
        </main>
      );
    }
    notFound();
  }
  if (project.status === "brouillon") redirect(`/recherche/${id}` as AnyRoute);

  const [matches, { data: sent }, { data: lotRows }] = await Promise.all([
    selection.data.length ? matchArtisans(supabase, id, 20) : Promise.resolve([]),
    supabase
      .from("requests")
      .select("project_id, artisan_id")
      .in("project_id", [id, ...lotIds]),
    lotIds.length
      ? supabase
          .from("projects")
          .select("id, trades(label)")
          .in("id", lotIds)
          .eq("parent_project_id", id)
      : Promise.resolve({ data: [] }),
  ]);
  const already = new Set((sent ?? []).map((r) => `${r.project_id}:${r.artisan_id}`));
  const pick = (projectId: string, ids: string[], found: typeof matches) =>
    (found ?? []).filter(
      (m) => ids.includes(m.artisan_id) && !already.has(`${projectId}:${m.artisan_id}`),
    );
  const chosen = pick(id, selection.data, matches);
  const lots = (
    await Promise.all(
      lotSelection.data.map(async (lot) => {
        const row = (lotRows ?? []).find((r) => r.id === lot.projectId);
        if (!row) return null;
        const artisans = pick(
          lot.projectId,
          lot.artisanIds,
          await matchArtisans(supabase, row.id, 20),
        );
        return artisans.length
          ? { projectId: row.id, trade: row.trades?.label ?? "", artisans }
          : null;
      }),
    )
  ).filter((lot) => lot !== null);
  if (chosen.length === 0 && lots.length === 0) redirect(`/recherche/${id}/artisans` as AnyRoute);
  const context = {
    projectId: id,
    artisanIds: chosen.map((a) => a.artisan_id),
    lots: lots.map((lot) => ({
      projectId: lot.projectId,
      artisanIds: lot.artisans.map((a) => a.artisan_id),
    })),
  };
  // Demande directe (ADR 0198, P2-57) : pas de liste d'artisans, le retour mène aux critères.
  const direct =
    lots.length === 0 &&
    chosen.length === 1 &&
    chosen[0]!.artisan_id === project.preferred_artisan_id;
  const backHref = direct ? `/recherche/${id}` : `/recherche/${id}/artisans`;
  const names = joinNames([
    ...new Set([...chosen, ...lots.flatMap((lot) => lot.artisans)].map((a) => a.display_name)),
  ]);

  let form;
  if (anonymous) {
    form = (
      <AccountStep
        actions={{
          signUp: signUpForRequest.bind(null, context),
          signIn: signInForRequest.bind(null, context),
          provider: continueWithProviderForRequest.bind(null, context),
        }}
        providers={oauthProviders}
      />
    );
  } else if (roleFromAppMetadata(auth.claims.app_metadata) !== "particulier") {
    form = <Alert tone="error">{t.notParticulier}</Alert>;
  } else {
    const [{ data: profile }, chantier] = await Promise.all([
      supabase
        .from("profiles")
        .select("phone, last_name")
        .eq("user_id", auth.claims.sub)
        .maybeSingle(),
      getChantierProjects(supabase, id),
    ]);
    // Chantier à plusieurs métiers (ADR 0168) : le message déjà écrit pour un autre métier.
    const { data: lastMessage } =
      chantier && chantier.projects.length > 1
        ? await supabase
            .from("requests")
            .select("message")
            .in(
              "project_id",
              chantier.projects.map((p) => p.id),
            )
            .not("message", "is", null)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle()
        : { data: null };
    form = (
      <RequestForm
        context={context}
        names={names}
        email={auth.claims.email ?? ""}
        phone={profile?.phone ?? null}
        lastName={profile?.last_name ?? null}
        defaultMessage={lastMessage?.message ?? null}
      />
    );
  }

  const summary = await getProjectSummary(supabase, id);
  const r = fr.search.results;
  const selected = (a: (typeof chosen)[number], key: string, trade?: string | null) => ({
    id: key,
    name: a.display_name,
    photoUrl: a.avatar_path ? publicUrl(supabase, "avatars", a.avatar_path) : null,
    trade: trade
      ? `${trade}${a.experience_years !== null ? ` · ${r.experience(a.experience_years)}` : ""}`
      : null,
    zone:
      a.zone_mode === "rayon" && a.zone_radius_km
        ? r.zoneRadius(a.zone_radius_km, a.zone_city)
        : r.zoneCommunes(a.zone_communes),
    availableNow: a.available_now,
  });

  return (
    <main className="bg-background">
      {/* Refonte « Nette » (ADR 0257) : le contenu à gauche, le résumé à droite. */}
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:order-last lg:self-start">
          <SelectedArtisansCard
            editHref={direct ? undefined : backHref}
            artisans={[
              ...chosen.map((a) => selected(a, a.artisan_id, summary?.trade)),
              ...lots.flatMap((lot) =>
                lot.artisans.map((a) => selected(a, `${lot.projectId}:${a.artisan_id}`, lot.trade)),
              ),
            ]}
          />
          {summary && (
            <>
              <div className="hidden lg:block">
                <ProjectSummaryCard summary={summary} />
              </div>
              {/* Téléphone (maquette « Envoyez votre demande ») : bande du besoin en premier. */}
              <ProjectSummaryBand summary={summary} className="order-first" />
            </>
          )}
        </aside>
        <div className="flex min-w-0 flex-col gap-6">
          <Link
            href={backHref as AnyRoute}
            className="rq-on inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t.back}
          </Link>
          <div className="rq-head flex flex-col gap-2">
            <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
              {anonymous ? t.accountTitle : t.title(names)}
            </h1>
            <p className="text-[0.9375rem] text-label sm:text-base">
              {anonymous ? t.accountIntro : t.intro}
            </p>
          </div>
          {form}
        </div>
      </div>
    </main>
  );
}
