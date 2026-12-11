"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { PageLoading } from "@/components/page-loading";
import { SecretaryNotIncluded } from "@/components/pro/secretary-not-included";
import { SecretaryView } from "@/components/pro/secretary-view";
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
      view={vue === "traites" ? "traites" : vue === "reglages" ? "reglages" : "a-traiter"}
      name={data.name}
      company={data.company}
      gauge={data.gauge}
      topUps={data.topUps}
      settings={data.settings}
      hours={data.hours}
      todo={data.todo}
      done={data.done}
      month={data.month}
      line={data.line}
    />
  );
}
