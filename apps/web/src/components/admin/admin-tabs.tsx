import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.admin.tabs;

/**
 * Rubriques du back-office à plusieurs pages (ADR 0283) : une entrée au menu, des onglets en
 * pilule en tête de page (comme Lancement), les filtres soulignés en dessous.
 */
export const ADMIN_TAB_SETS = {
  compliance: {
    label: t.compliance.title,
    tabs: [
      { key: "renewals", href: "/admin/conformite", label: t.compliance.renewals },
      { key: "expiring", href: "/admin/conformite/echeances", label: t.compliance.expiring },
      { key: "spotChecks", href: "/admin/conformite/controles", label: t.compliance.spotChecks },
    ],
  },
  subscriptions: {
    label: fr.admin.nav.subscriptions,
    tabs: [
      { key: "subscriptions", href: "/admin/abonnements", label: t.subscriptions.subscriptions },
      { key: "topUps", href: "/admin/abonnements/recharges", label: t.subscriptions.topUps },
      {
        key: "menaoInvoices",
        href: "/admin/abonnements/factures",
        label: t.subscriptions.menaoInvoices,
      },
    ],
  },
  technical: {
    label: t.technical.title,
    tabs: [
      { key: "ai", href: "/admin/technique", label: t.technical.ai },
      { key: "webhooks", href: "/admin/technique/notifications", label: t.technical.webhooks },
      {
        key: "einvoices",
        href: "/admin/technique/factures-electroniques",
        label: t.technical.einvoices,
      },
    ],
  },
} as const;
export type AdminTabSet = keyof typeof ADMIN_TAB_SETS;

/**
 * Onglets en pilule (ADR 0283) : rubriques du menu et fiches (fiche artisan, ADR 0285). Onglet
 * courant passé par la page ; `count` affiche un compteur à côté du libellé.
 */
export function PillTabs({
  label,
  tabs,
  current,
}: {
  label: string;
  tabs: readonly { key: string; href: string; label: string; count?: number }[];
  current: string;
}) {
  return (
    <nav
      aria-label={label}
      className="flex w-max max-w-full gap-1 overflow-x-auto rounded-pill border border-border bg-surface p-1 shadow-card [scrollbar-width:none]"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href as AnyRoute}
          aria-current={tab.key === current ? "page" : undefined}
          className="group flex min-h-10 items-center gap-2 rounded-pill px-4 text-sm whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 aria-[current=page]:bg-ink aria-[current=page]:font-semibold aria-[current=page]:text-white"
        >
          {tab.label}
          {tab.count ? (
            <span className="rounded-pill bg-background px-1.5 text-xs font-semibold text-label tabular-nums group-aria-[current=page]:bg-white/20 group-aria-[current=page]:text-white">
              {tab.count}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

/**
 * Onglets en pilule d'une rubrique. Onglet courant passé par la page (rendu serveur, sans
 * script) ; `counts` affiche un compteur à côté du libellé (éléments à traiter).
 */
export function AdminTabs<S extends AdminTabSet>({
  set,
  current,
  counts = {},
}: {
  set: S;
  current: (typeof ADMIN_TAB_SETS)[S]["tabs"][number]["key"];
  counts?: Partial<Record<string, number>>;
}) {
  const { label, tabs } = ADMIN_TAB_SETS[set];
  return (
    <PillTabs
      label={label}
      current={current}
      tabs={tabs.map((tab) => ({ ...tab, count: counts[tab.key] }))}
    />
  );
}

/**
 * En-tête d'une page d'onglet (F-479) : ses chiffres, ses pages (`set`) et une phrase. Le titre de la
 * rubrique et ses onglets sont au-dessus, dans la tête commune (`SectionHead`).
 */
export function AdminSectionHeader<S extends AdminTabSet>({
  set,
  current,
  counts,
  aside,
  figures,
  lead,
}: {
  set?: S;
  current?: (typeof ADMIN_TAB_SETS)[S]["tabs"][number]["key"];
  counts?: Partial<Record<string, number>>;
  aside?: ReactNode;
  figures?: ReactNode;
  lead?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      {figures}
      {set && current && <AdminTabs set={set} current={current} counts={counts} />}
      {(lead || aside) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          {lead && <div className="max-w-3xl text-[0.9375rem] text-label">{lead}</div>}
          {aside}
        </div>
      )}
    </div>
  );
}
