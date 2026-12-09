import { ArrowRight, CircleCheck, Phone } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProjectSummaryCard } from "@/components/project/project-summary-card";
import { SelectedArtisansCard } from "@/components/project/selected-artisans-card";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { publicUrl } from "@/lib/project/artisans";
import { getChantierProjects } from "@/lib/project/chantier";
import { joinNames } from "@/lib/project/names";
import { getProjectSummary } from "@/lib/project/summary";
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
  const requests = (data ?? []).filter((r) => sentNow.has(r.project_id) && r.status === "envoyee");
  if (requests.length === 0) notFound();
  // Délai de réponse habituel de chaque artisan contacté (ADR 0221).
  const { data: bands } = await supabase.rpc("particulier_response_bands", {
    p_request_ids: requests.map((r) => r.request_id),
  });
  const bandOf = new Map((bands ?? []).map((b) => [b.request_id, b.tranche]));
  const hhmm = (v: string | null) => (v ?? "").slice(0, 5).replace(":", " h ");
  const names = joinNames([...new Set(requests.map((r) => r.artisan_name))]);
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
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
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
        <div className="flex flex-col items-center gap-6">
          <section className="flex w-full flex-col items-center gap-4 rounded-card border border-border bg-surface px-6 py-10 text-center shadow-card">
            <span className="inline-flex size-16 items-center justify-center rounded-full bg-success text-white ring-8 ring-success-soft">
              <CircleCheck aria-hidden="true" className="size-8" />
            </span>
            <h1 className="max-w-xl text-[1.75rem] leading-[1.08] font-medium tracking-tight sm:text-[2.25rem]">
              {t.sentTitle(names)}
            </h1>
            <p className="max-w-lg text-sm text-muted-foreground">
              {t.sentText(names, artisanIds.length > 1)}
            </p>
            <div className="mt-2 flex w-full max-w-lg flex-col items-center gap-1.5 rounded-input bg-primary-soft px-4 py-4 text-sm">
              <p className="inline-flex items-center gap-1.5 font-medium text-primary-strong">
                <Phone aria-hidden="true" className="size-4" />
                {t.reminder}
              </p>
              <p className="text-foreground/80">
                {last?.callback_mode === "plage"
                  ? t.sentCallbackRange(hhmm(last.callback_from), hhmm(last.callback_to))
                  : t.sentCallbackAsap}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              {known ? t.sentNextDirect : t.sentNext(artisanIds.length > 1)}
            </p>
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
                      href={`/recherche/${p.id}/artisans` as Route}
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
          <ButtonLink href="/mon-espace" size="lg">
            {t.follow}
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
