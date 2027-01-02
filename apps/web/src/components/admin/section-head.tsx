"use client";

import { teamAllows, type TeamAccess } from "@menao/core";
import { Eye } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { adminPlace, isTabPage, tabHref, tabsFor } from "./sections";
import "./admin.css";

/**
 * Rubrique qu'on peut lire sans y agir : une phrase le dit, sur ses listes et ses fiches. Une action
 * refusée par le serveur le redit plus fort (`?acces=lecture`).
 */
function ReadOnlyNote({ access }: { access: TeamAccess }) {
  const place = adminPlace(usePathname(), useSearchParams().get("vue"));
  const refused = useSearchParams().get("acces") === "lecture";
  const need = place?.tab.need ?? place?.section.need ?? true;
  if (!refused && teamAllows(access, need, 2)) return null;
  return (
    <p role={refused ? "alert" : "note"} data-refused={refused || undefined} className="ad-note">
      <Eye aria-hidden="true" className="size-4.5 shrink-0" />
      {refused ? fr.admin.team.refused : fr.admin.readOnly}
    </p>
  );
}

/**
 * Tête d'une rubrique (F-479, ADR 0640) : son nom, une phrase et ses onglets, posés une seule fois
 * pour toutes ses pages. Rien sur une fiche, qui a son retour et son titre.
 */
export function SectionHead({ access }: { access: TeamAccess }) {
  const pathname = usePathname();
  const view = useSearchParams().get("vue");
  const place = isTabPage(pathname) ? adminPlace(pathname, view) : null;
  const strip = useRef<HTMLElement>(null);
  // Téléphone : l'onglet ouvert reste visible dans la rangée qui défile.
  useEffect(() => {
    const row = strip.current;
    const on = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [pathname, view]);
  if (!place) return <ReadOnlyNote access={access} />;
  const { section, tab: current } = place;
  const tabs = tabsFor(section, access);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="ad-title">{section.label}</h1>
        <p className="mt-1 text-muted-foreground">{section.intro}</p>
      </div>
      {tabs.length > 1 && (
        <nav ref={strip} aria-label={fr.admin.sections.tabsOf(section.label)} className="ad-tabs">
          {tabs.map((tab) => (
            <Link
              key={tab.label}
              href={tabHref(tab) as AnyRoute}
              aria-current={tab === current ? "page" : undefined}
              className="ad-tab"
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}
      <ReadOnlyNote access={access} />
    </div>
  );
}
