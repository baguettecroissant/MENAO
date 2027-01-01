"use client";

import { Map as MapIcon } from "lucide-react";
import { fr } from "@/i18n/fr";
import { ChipLink } from "./kit";

const t = fr.advisor.field;

/** Terrain : qui rencontrer, ses artisans, la carte et la tournée (F-514). */
export function TerrainNav({
  active,
  hrefs = {},
}: {
  active: "meet" | "mine" | "map" | "tour";
  /** La liste et la carte gardent leurs filtres. */
  hrefs?: { meet?: string; map?: string };
}) {
  return (
    <nav aria-label={fr.commercialField.terrain.viewsLabel} className="chips">
      <ChipLink href={hrefs.meet ?? "/commercial/prospects"} on={active === "meet"}>
        {t.meet}
      </ChipLink>
      <ChipLink href="/commercial/artisans" on={active === "mine"}>
        {t.mine}
      </ChipLink>
      <ChipLink href={hrefs.map ?? "/commercial/prospects?vue=carte"} on={active === "map"}>
        {t.map}
      </ChipLink>
      <ChipLink href="/commercial/tournee" on={active === "tour"}>
        <MapIcon aria-hidden="true" className="i" />
        {t.tour}
      </ChipLink>
    </nav>
  );
}
