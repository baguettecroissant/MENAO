import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { PageClosing } from "@/components/site-decors/page-closing";
import { NIGHT_STREET } from "@/components/site-decors/shots";
import { TradeWall } from "@/components/site-decors/trades/trade-wall";
import { fr } from "@/i18n/fr";
import { seoCatalog } from "@/lib/site/catalog";
import { sharedAs } from "@/lib/site/images";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.home;

export const revalidate = 3600;

export const metadata: Metadata = {
  title: `${t.tradesPage.title} — MENAO`,
  description: t.tradesSubtitle,
  alternates: { canonical: "/metiers" },
  ...sharedAs("metiers", "/metiers"),
};

/**
 * Page carrefour des métiers (ADR 0264) : tous les métiers actifs, vers leurs pages, pour les
 * visiteurs et pour relier les pages locales entre elles. Une maison de Nice par métier.
 */
export default async function TradesPage() {
  const { trades } = await seoCatalog();
  return (
    <main className="sd-main">
      <TradeWall
        label={t.tradesPage.title}
        trades={trades.map(({ code, label }) => ({
          code,
          label,
          detail: fr.tradeDomains[code]?.label,
        }))}
      >
        <Breadcrumbs
          items={[{ label: fr.site.home, href: "/" }, { label: t.tradesPage.breadcrumb }]}
        />
        <h1 id="metiers-title" className="sd-title">
          {frenchSpacing(t.tradesTitle)}
        </h1>
        <p className="sd-lead">{frenchSpacing(t.tradesSubtitle)}</p>
      </TradeWall>
      <PageClosing id="metiers-cta" shot={NIGHT_STREET.shot} ground={NIGHT_STREET.ground} />
    </main>
  );
}
