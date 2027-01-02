import Link from "next/link";
import type { ReactNode } from "react";
import { MoneyFigures } from "@/components/pro/money-figures";
import { fr } from "@/i18n/fr";
import {
  ARTISAN_FILE_STATUSES,
  type ArtisanFileFilter,
  type ArtisanFileStatus,
} from "@/lib/admin/artisan-file-statuses";
import type { AnyRoute } from "@/lib/route";

const t = fr.admin.list;

/**
 * En-tête des artisans (ADR 0283, 0640) : chiffres, recherche, puis un filtre par statut.
 */
export function ArtisanFilesHeader({
  current,
  byStatus,
  stalled,
  software = 0,
  children,
}: {
  current: ArtisanFileFilter | "inscriptions";
  byStatus: Map<ArtisanFileStatus, number>;
  stalled: number;
  /** Comptes au logiciel seul (F-515) : leur filtre n'apparaît que s'il y en a. */
  software?: number;
  /** Recherche, entre les chiffres et les filtres. */
  children?: ReactNode;
}) {
  const tabs = [
    {
      key: "tous",
      href: "/admin/artisans",
      label: t.all,
      count: ARTISAN_FILE_STATUSES.reduce((sum, s) => sum + (byStatus.get(s) ?? 0), 0),
    },
    ...ARTISAN_FILE_STATUSES.map((s) => ({
      key: s,
      href: `/admin/artisans?statut=${s}`,
      label: fr.admin.statuses[s],
      count: byStatus.get(s) ?? 0,
    })),
    ...(software > 0 || current === "logiciel"
      ? [
          {
            key: "logiciel",
            href: "/admin/artisans?statut=logiciel",
            label: t.software,
            count: software,
          },
        ]
      : []),
  ];
  return (
    <div className="flex flex-col gap-6">
      <MoneyFigures
        label={t.figuresLabel}
        dense
        cells={[
          {
            label: fr.admin.stalled.title,
            short: fr.admin.stalled.title.toLowerCase(),
            value: String(stalled),
            hint: t.stalledHint,
          },
          {
            label: fr.admin.statuses.en_verification,
            short: fr.admin.statuses.en_verification.toLowerCase(),
            value: String(byStatus.get("en_verification") ?? 0),
            hint: t.pendingHint,
          },
          {
            label: fr.admin.statuses.valide,
            short: fr.admin.statuses.valide.toLowerCase(),
            value: String(byStatus.get("valide") ?? 0),
            hint: t.validHint,
          },
          {
            label: fr.admin.statuses.suspendu,
            value: String(byStatus.get("suspendu") ?? 0),
            hint: t.suspendedHint,
            desktopOnly: true,
          },
        ]}
      />
      {children}
      {/* Les inscriptions en cours ont leur onglet : pas de filtre à cet endroit. */}
      {current !== "inscriptions" && (
        <nav
          aria-label={t.filters}
          className="-mx-1 flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]"
        >
          {tabs.map((tab) => (
            <Link
              key={tab.key}
              href={tab.href as AnyRoute}
              aria-current={tab.key === current ? "page" : undefined}
              aria-label={t.tab(tab.label, tab.count)}
              className="-mb-px flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-2 text-[0.9375rem] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
            >
              {tab.label}
              {tab.count > 0 && (
                <span aria-hidden="true" className="tabular-nums">
                  · {tab.count}
                </span>
              )}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
