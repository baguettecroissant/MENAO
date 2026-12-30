"use client";

import { Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useState } from "react";
import { fr } from "@/i18n/fr";
import type { ShellAccount } from "@/lib/client/shell";
import { AGENT_BAR_ID } from "./agent-slots";
import { barItems, isActive, type Badges } from "./nav-config";
import { openQuickActions } from "./quick-event";

const t = fr.appShell;

/**
 * Barre du bas de l'espace artisan sur téléphone et tablette debout (F-456, ADR 0619) : quatre
 * rubriques selon la place dans l'entreprise, l'assistant et son petit « + » au centre (`AgentCorner`
 * y pose son portrait). Le reste est derrière le rond du compte (`WorkbenchTop`). Un écran qui a sa
 * propre barre d'action (`data-dock`) la remplace.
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
  const items = barItems(space, account?.teamPosition);
  // Un chantier commence par une demande : sans rubrique à elle, elle se compte sur Chantiers.
  const withRequests = items.some((item) => item.badge === "requests");
  return (
    <nav aria-label={t.bar.label} className="wk-bar">
      {items.map((item, index) => {
        const on = isActive(item, here);
        const Icon = item.icon;
        const badge = item.badge ?? (item.object === "casque" && !withRequests ? "requests" : null);
        const count = badge === "requests" || badge === "messages" ? (badges[badge] ?? 0) : 0;
        return (
          <Fragment key={item.href}>
            {index === 2 && (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={(event) => openQuickActions(event.currentTarget)}
                className="wk-plus"
              >
                <span className="sr-only">{t.bar.add}</span>
                <span id={AGENT_BAR_ID} className="contents" />
                <span aria-hidden="true" className="wk-plus-sign">
                  <Plus strokeWidth={2.4} />
                </span>
              </button>
            )}
            <Link
              href={item.href as Route}
              onClick={() => setTapped({ href: item.href, from: pathname })}
              aria-current={on ? "page" : undefined}
              className="wk-tab"
            >
              <span className="relative">
                {Icon && (
                  <Icon aria-hidden="true" className="size-6" strokeWidth={on ? 2.3 : 1.9} />
                )}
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
