import { ArrowRight, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ProjectSummaryCard } from "@/components/project/project-summary-card";
import { SelectedArtisansCard } from "@/components/project/selected-artisans-card";
import { RequestDoors } from "@/components/site-decors/contact/request-doors";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { publicUrl } from "@/lib/project/artisans";
import { getChantierProjects } from "@/lib/project/chantier";
import { joinNames } from "@/lib/project/names";
import { getProjectSummary } from "@/lib/project/summary";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

const t = fr.search.request;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: fr.myRequests.title, robots: { index: false } };

/** Confirmation de l'envoi (F-11), maquette « Votre demande est envoyée ». */
export default async function RequestSentPage({
  params,
  searchParams,
}: PageProps<"/recherche/[id]/envoyee">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  // Un seul envoi pour plusieurs métiers (ADR 0170) : les lots envoyés en même temps.
  const lotIds = ([] as string[])
    .concat((await searchParams).lot ?? [])
    .filter((v) => UUID.test(v));
  const supabase = await createClient();
  const [{ data }, summary, { data: last }, chantier] = await Promise.all([
    supabase.rpc("particulier_requests"),
    getProjectSummary(supabase, id),
    supabase
      .from("requests")
      .select("callback_mode, callback_from, callback_to")
      .in("project_id", [id, ...lotIds])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    getChantierProjects(supabase, id),
  ]);
  const sentNow = new Set([
    id,
    ...lotIds.filter((lot) => chantier?.projects.some((p) => p.id === lot)),
  ]);
  // Tous les états (F-491) : demande en vérification, ou page rouverte après une réponse.
  const requests = (data ?? []).filter((r) => sentNow.has(r.project_id));
  if (requests.length === 0) redirect("/mon-espace");
  const checking = requests.filter((r) => r.status === "a_verifier");
  const waiting = requests.some((r) => r.status === "envoyee");
  // Délai de réponse habituel de chaque artisan contacté (ADR 0221).
  const { data: bands } = await supabase.rpc("particulier_response_bands", {
    p_request_ids: requests.map((r) => r.request_id),
  });
  const bandOf = new Map((bands ?? []).map((b) => [b.request_id, b.tranche]));
  const hhmm = (v: string | null) => (v ?? "").slice(0, 5).replace(":", " h ");
  const uniqueNames = [...new Set(requests.map((r) => r.artisan_name))];
  const names = joinNames(uniqueNames);
  // Même artisan pour deux métiers (P2-7) : une seule personne, accords au singulier.
  const artisanIds = [...new Set(requests.map((r) => r.artisan_id))];
  // « Redemander un devis » (ADR 0173) : un chantier commun, ses coordonnées sont déjà connues.
  const { data: known } =
    artisanIds.length === 1
      ? await supabase
          .from("chantiers")
          .select("id")
          .eq("artisan_id", artisanIds[0]!)
          .limit(1)
          .maybeSingle()
      : { data: null };
  // Chantier à plusieurs métiers (ADR 0168) : les métiers pas encore contactés.
  const contacted = new Set((data ?? []).map((r) => r.project_id));
  const others = (chantier?.projects ?? []).filter(
    (p) => !sentNow.has(p.id) && !contacted.has(p.id),
  );
  const workOrder = (chantier?.projects ?? []).map((p) => p.trade).filter(Boolean);

  return (
    <main className="bg-background">
      {/* Refonte « Nette » (ADR 0257) : le contenu à gauche, le résumé à droite. */}
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-6 sm:px-6 sm:py-10 xl:grid-cols-[minmax(0,1fr)_20rem] 3xl:max-w-app 3xl:grid-cols-[minmax(0,1fr)_26rem] 3xl:px-10">
        <aside className="order-last flex flex-col gap-4">
          <SelectedArtisansCard
            artisans={requests.map((r) => ({
              id: r.request_id,
              name: r.artisan_name,
              photoUrl: r.artisan_avatar_path
                ? publicUrl(supabase, "avatars", r.artisan_avatar_path)
                : null,
              trade: r.trade_label,
              responseBand: bandOf.get(r.request_id) ?? null,
            }))}
          />
          {bandOf.size > 0 && (
            <p className="px-1 text-xs text-muted-foreground">{t.responseNote}</p>
          )}
          {summary && <ProjectSummaryCard summary={summary} editable={false} />}
        </aside>
        <div className="@container flex min-w-0 flex-col items-center gap-6">
          {/* La demande tombe dans la porte de chaque artisan (F-356, ADR 0538). */}
          <section
            className={`flex w-full flex-col overflow-hidden rounded-card bg-surface shadow-card 3xl:min-h-[36rem] ${uniqueNames.length > 1 ? "@3xl:flex-row-reverse" : "@xl:flex-row-reverse"}`}
          >
            <RequestDoors
              names={uniqueNames}
              className={`h-64 shrink-0 @md:h-80 ${uniqueNames.length > 1 ? "@3xl:h-auto @3xl:w-[24rem] @6xl:w-[42rem]" : "@xl:h-auto @xl:w-56 @2xl:w-72 @3xl:w-80 @6xl:w-[34rem]"}`}
            />
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-4 px-6 py-8 sm:px-8 @xl:py-14 3xl:gap-6 3xl:px-16">
              <h1 className="max-w-xl text-[1.75rem] leading-[1.08] font-medium tracking-tight text-balance sm:text-[2.25rem] 3xl:max-w-3xl 3xl:text-[3.5rem]">
                {t.sentTitle(names)}
              </h1>
              {/* « A bien reçu votre demande » : seulement si elle est chez l'artisan. */}
              {checking.length > 0 ? (
                <p className="max-w-lg text-sm text-pretty text-muted-foreground">
                  {fr.myRequests.verificationHint}
                </p>
              ) : waiting ? (
                <p className="max-w-lg text-sm text-pretty text-muted-foreground">
                  {t.sentText(names, artisanIds.length > 1)}
                </p>
              ) : (
                <ul className="flex max-w-lg flex-col gap-1 text-sm text-muted-foreground">
                  {requests.map((r) => (
                    <li key={r.request_id}>
                      {t.sentStatus(r.artisan_name, fr.myRequests.status[r.status])}
                    </li>
                  ))}
                </ul>
              )}
              {/* Rappel et coordonnées à venir : seulement tant qu'une réponse est attendue. */}
              {(waiting || checking.length > 0) && (
                <>
                  <div className="flex w-full max-w-lg flex-col gap-1.5 border-y border-border py-4 text-sm">
                    <p className="inline-flex items-center gap-1.5 font-medium">
                      <Phone aria-hidden="true" className="size-4" />
                      {t.reminder}
                    </p>
                    <p className="text-foreground/80">
                      {last?.callback_mode === "plage"
                        ? t.sentCallbackRange(hhmm(last.callback_from), hhmm(last.callback_to))
                        : t.sentCallbackAsap}
                    </p>
                  </div>
                  <p className="max-w-lg text-xs text-pretty text-muted-foreground">
                    {known ? t.sentNextDirect : t.sentNext(artisanIds.length > 1)}
                  </p>
                </>
              )}
            </div>
          </section>
          {others.length > 0 && (
            <section
              aria-labelledby="autres-metiers"
              className="flex w-full flex-col gap-3 rounded-card border border-primary-soft bg-primary-softer p-5 sm:p-6"
            >
              <h2 id="autres-metiers" className="text-lg font-medium">
                {t.otherLots.title}
              </h2>
              <p className="text-sm text-muted-foreground">{t.otherLots.lead}</p>
              <ul className="flex flex-col gap-2">
                {others.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/recherche/${p.id}/artisans` as AnyRoute}
                      className="flex min-h-12 items-center justify-between gap-3 rounded-input border border-border bg-surface px-4 text-sm font-medium transition-colors hover:bg-background"
                    >
                      {t.otherLots.choose(p.trade)}
                      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-primary" />
                    </Link>
                  </li>
                ))}
              </ul>
              {workOrder.length > 1 && (
                <p className="text-xs text-muted-foreground">{t.workOrder(workOrder.join(", "))}</p>
              )}
            </section>
          )}
          <ButtonLink href="/mon-espace" size="lg" className="max-w-full text-center leading-tight">
            {t.follow}
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
