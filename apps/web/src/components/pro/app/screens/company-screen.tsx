"use client";

import { useQuery } from "@tanstack/react-query";
import { PageLoading } from "@/components/page-loading";
import { CompanyView } from "@/components/pro/company-view";
import { companyQuery } from "@/lib/artisan/menu-queries";

/**
 * « Mon entreprise » (lot 104, ADR 0447), affiché par le navigateur (navigation sans serveur,
 * ADR 0413).
 */
export function CompanyScreen() {
  const { data } = useQuery(companyQuery);
  if (!data) return <PageLoading />;
  return <CompanyView company={data.company} />;
}
