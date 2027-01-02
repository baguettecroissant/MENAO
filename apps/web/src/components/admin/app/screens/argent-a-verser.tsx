"use client";

import Link from "next/link";
import { AdminSectionHeader } from "@/components/admin/admin-tabs";
import { CommercialStatementsCard } from "@/components/admin/commercial-statements-card";
import { FilterChips } from "@/components/admin/list-controls";
import { useTeamAccess } from "@/components/admin/team-access";
import { PageLoading } from "@/components/page-loading";
import { Alert, Card, CardTitle, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

const t = fr.admin.payouts;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });

/** « À verser » (ADR 0640) : ce que MENAO doit aux conseillers et aux partenaires. */
export function PayoutsScreen() {
  const { data, isPlaceholderData } = useAdminView("a-verser");
  const { sees } = useTeamAccess();
  if (data === undefined) return <PageLoading inMain />;
  const { month, months, statements, partners, toReview } = data;
  const openPartners = sees("commerciaux");

  return (
    <div className="flex flex-col gap-6" aria-busy={isPlaceholderData || undefined}>
      <AdminSectionHeader lead={t.lead} />
      <FilterChips
        label={t.month}
        items={months.map((key) => ({
          key,
          href: `/admin/a-verser?mois=${key}` as AnyRoute,
          label: monthName.format(new Date(`${key}-01`)),
          active: key === month,
        }))}
      />
      <CommercialStatementsCard month={month} rows={statements} />

      <Card className="flex flex-col gap-4">
        <CardTitle
          title={t.partners}
          action={
            <TextLink
              href={"/admin/partenaires/export" as AnyRoute}
              className="text-sm"
              prefetch={false}
            >
              {fr.admin.partners.commissions.export}
            </TextLink>
          }
        />
        {toReview > 0 && (
          <Alert tone="info">{fr.admin.partners.quality.listToReview(toReview)}</Alert>
        )}
        {partners.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noPartner}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[30rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-normal">
                    {fr.admin.partners.columns.partner}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">
                    {fr.admin.partners.columns.pending}
                  </th>
                  <th scope="col" className="py-2 pl-3 text-right font-normal">
                    {fr.admin.partners.columns.validated}
                  </th>
                </tr>
              </thead>
              <tbody>
                {partners.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="py-3 pr-3 font-semibold">
                      {openPartners ? (
                        <Link
                          href={`/admin/partenaires/${p.id}` as AnyRoute}
                          className="text-primary-strong hover:underline"
                        >
                          {p.nom}
                        </Link>
                      ) : (
                        p.nom
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {euros.format(p.pending_cents / 100)}
                    </td>
                    <td className="py-3 pl-3 text-right font-semibold tabular-nums">
                      {euros.format(p.validated_cents / 100)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
