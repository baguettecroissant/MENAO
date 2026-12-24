"use client";

import { ADMIN_POLES, type AdminPole } from "@menao/core";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SearchForm } from "@/components/admin/list-controls";
import { OverviewHead } from "@/components/admin/overview-head";
import { OverviewScreen } from "@/components/admin/overview-screen";
import { PageLoading } from "@/components/page-loading";
import { Alert, Card } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { useAdminView } from "../use-admin-view";

/**
 * Accueil et recherche globale du back-office, affichés par le navigateur (navigation sans
 * serveur, ADR 0419) : depuis le cache dès le clic, puis avec les données fraîches.
 */

/**
 * Accueil du back-office (F-58, ADR 0045) : vue d'ensemble de toute la plateforme ; `?pole=`
 * filtre la file « À traiter » (ADR 0133), sans relire les données. L'heure affichée est celle de
 * la lecture ; l'actualisation en direct relit la page, qui renvoie la vue au cache.
 */
export function AdminHomeScreen() {
  const { data, dataUpdatedAt } = useAdminView("accueil");
  const raw = useSearchParams().get("pole");
  if (data === undefined) {
    // La ville et le titre sont là tout de suite ; la file et les chiffres arrivent avec les données.
    return (
      <PageLoading
        inMain
        cover={
          <OverviewHead
            now={new Date()}
            current="summary"
            intro={fr.admin.overview.intro}
            aside={<span className="block h-5" />}
          />
        }
      />
    );
  }
  const pole = (ADMIN_POLES as readonly string[]).includes(String(raw)) ? (raw as AdminPole) : null;
  if (!data.overview) return <Alert tone="error">{fr.errors.generic}</Alert>;
  return (
    <OverviewScreen
      overview={data.overview}
      activity={data.activity}
      todo={data.todo}
      newArtisans={data.newArtisans}
      leadAlerts={data.leadAlerts}
      paceAlerts={data.paceAlerts}
      tower={data.tower}
      now={new Date(dataUpdatedAt)}
      pole={pole}
    />
  );
}

const s = fr.admin.search;
const SEARCH_PATH = "/admin/recherche";
const GROUPS = ["personne", "artisan", "chantier", "devis", "facture"] as const;

type Result = {
  kind: string;
  id: string;
  label: string;
  detail: string | null;
  tag: string | null;
};

/** Destination et étiquette lisible d'un résultat de la recherche globale (ADR 0047). */
function describe(r: Result): { href: string; tag: string | null } {
  switch (r.kind) {
    case "personne":
      return {
        href: `/admin/personnes/${r.id}`,
        tag: r.tag ? (fr.roles[r.tag as keyof typeof fr.roles] ?? r.tag) : null,
      };
    case "artisan":
      return {
        href: `/admin/artisans/${r.id}`,
        tag: r.tag ? (s.artisanStatus[r.tag] ?? r.tag) : null,
      };
    case "devis":
      return {
        href: `/admin/chantiers/${r.id}`,
        tag: r.tag ? (fr.admin.followUp.chantiers.quoteStatus[r.tag] ?? r.tag) : null,
      };
    case "facture":
      return {
        href: `/admin/chantiers/${r.id}`,
        tag: r.tag ? (fr.admin.followUp.chantiers.paymentKinds[r.tag] ?? r.tag) : null,
      };
    default:
      return {
        href: `/admin/chantiers/${r.id}`,
        tag: r.tag
          ? (fr.pro.chantiers.status[r.tag as keyof typeof fr.pro.chantiers.status] ?? r.tag)
          : null,
      };
  }
}

/**
 * Recherche globale du back-office (F-52, ADR 0047) : personnes, artisans (nom ou SIRET),
 * chantiers, devis et factures (numéro), chacun menant à sa fiche.
 */
export function AdminSearchScreen() {
  const { data, isPlaceholderData } = useAdminView("recherche");
  if (data === undefined) return <PageLoading inMain />;
  const { query, results } = data;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {s.title}
        </h1>
        <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{s.intro}</p>
      </div>
      <SearchForm action={SEARCH_PATH} label={s.refine} placeholder={s.placeholder} query={query} />
      {!query ? (
        <p className="text-sm text-muted-foreground">{s.prompt}</p>
      ) : results.length === 0 ? (
        <p className="text-sm text-muted-foreground" role="status">
          {s.empty(query)}
        </p>
      ) : (
        <div
          aria-busy={isPlaceholderData || undefined}
          className={`grid items-start gap-4 md:grid-cols-2 ${isPlaceholderData ? "opacity-60" : ""}`}
        >
          {GROUPS.map((group) => {
            const rows = results.filter((r) => r.kind === group);
            if (!rows.length) return null;
            return (
              <Card key={group}>
                <section aria-label={s.groups[group]} className="flex flex-col gap-3">
                  <h2 className="text-lg font-medium">{s.groups[group]}</h2>
                  <ul className="flex flex-col">
                    {rows.map((r) => {
                      const { href, tag } = describe(r);
                      return (
                        <li
                          key={`${r.kind}-${r.id}-${r.label}`}
                          className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-border py-2 text-sm first:border-t-0 first:pt-0"
                        >
                          <span className="flex min-w-0 flex-col">
                            <Link
                              href={href as Route}
                              className="font-medium text-primary underline-offset-2 hover:underline"
                            >
                              {r.label}
                            </Link>
                            {r.detail && (
                              <span className="truncate text-xs text-muted-foreground">
                                {r.detail}
                              </span>
                            )}
                          </span>
                          {tag && <span className="text-xs text-muted-foreground">{tag}</span>}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
