"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { PageLoading } from "@/components/page-loading";
import { SecretaryNotIncluded } from "@/components/pro/secretary-not-included";
import { SecretaryView, secretaryViewName } from "@/components/pro/secretary-view";
import { secretaryQuery } from "@/lib/artisan/menu-queries";

/**
 * Rubrique « Secrétaire » (ADR 0244), affichée par le navigateur (navigation sans serveur,
 * ADR 0414) : appels à traiter, historique et réglages changent sur place (?vue=…).
 */
export function SecretaryScreen() {
  const params = useSearchParams();
  const { data } = useQuery(secretaryQuery);
  if (!data) return <PageLoading />;
  if (data.kind === "excluded") return <SecretaryNotIncluded patron={data.patron} />;
  const vue = params.get("vue");
  return (
    <SecretaryView
      view={secretaryViewName(vue)}
      name={data.name}
      company={data.company}
      gauge={data.gauge}
      topUps={data.topUps}
      settings={data.settings}
      hours={data.hours}
      trades={data.trades}
      todo={data.todo}
      all={data.all}
      week={data.week}
      line={data.line}
      callers={data.callers}
      links={data.links}
      extras={data.extras}
      patron={data.patron}
    />
  );
}
