"use client";

import { Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useState } from "react";
import { fr } from "@/i18n/fr";
import type { ShellAccount } from "@/lib/client/shell";
import { barItems, isActive, type Badges } from "./nav-config";
import { openQuickActions } from "./quick-event";

const t = fr.appShell;

/**
 * Barre du bas de l'espace artisan sur téléphone et tablette debout (F-454, ADR 0616) : quatre
 * rubriques selon la place dans l'entreprise, « + » au centre. Le reste est dans le menu ☰. Un
 * écran qui a sa propre barre d'action (`data-dock`) la remplace.
 */
export function WorkbenchBar({
  space,
  account,
  badges,
}: {
  space: "pro" | "exemples";
  account: ShellAccount | null;
  badges: Badges;
}) {
  const pathname = usePathname();
  // Rubrique touchée, allumée tout de suite, sans attendre la page.
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  const here = tapped?.from === pathname ? tapped.href : pathname;
  return (
    <nav aria-label={t.bar.label} className="wk-bar">
      {barItems(space, account?.role, account?.teamPosition).map((item, index) => {
        const on = isActive(item, here);
        const Icon = item.icon;
        // Un seul compteur ici : les demandes à traiter. Les messages ont le leur en haut.
        const count = item.badge === "requests" ? (badges.requests ?? 0) : 0;
        return (
          <Fragment key={item.href}>
            {index === 2 && (
              <button
                type="button"
                aria-label={t.bar.add}
                aria-haspopup="dialog"
                onClick={(event) => openQuickActions(event.currentTarget)}
                className="wk-plus"
              >
                <Plus aria-hidden="true" className="size-7" strokeWidth={2.4} />
              </button>
            )}
            <Link
              href={item.href as Route}
              onClick={() => setTapped({ href: item.href, from: pathname })}
              aria-current={on ? "page" : undefined}
              className="wk-tab"
            >
              <span className="relative">
                <Icon aria-hidden="true" className="size-6" strokeWidth={on ? 2.3 : 1.9} />
                {count > 0 && (
                  <span aria-hidden="true" className="wk-tab-count">
                    {t.badge(count)}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate">{item.label}</span>
              {count > 0 && <span className="sr-only">, {t.toDo(count)}</span>}
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}
