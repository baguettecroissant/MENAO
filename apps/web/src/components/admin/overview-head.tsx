import type { ReactNode } from "react";
import { CityHead } from "@/components/bay/bay";
import { AdminTabs } from "./admin-tabs";
import { fr } from "@/i18n/fr";

/**
 * En-tête des deux onglets de la Vue d'ensemble (F-359, ADR 0540) : la ville à l'heure de Nice, le
 * titre et la phrase sur la mer, puis les onglets de la rubrique (ADR 0283). Pleine largeur : elle
 * annule les marges du <main> du back-office.
 */
export function OverviewHead({
  now,
  current,
  intro,
  aside,
}: {
  now: Date;
  current: "summary" | "activity";
  intro: string;
  /** Sous la phrase : l'heure de la dernière actualisation. */
  aside?: ReactNode;
}) {
  return (
    <div className="-mx-4 -mt-6 sm:-mx-6 xl:-mx-8 2xl:-mx-10">
      <CityHead now={now} labelledBy="vue-ensemble" flat={current === "activity"}>
        <div className="bay-text relative flex flex-col gap-1.5 px-4 pt-4 text-white sm:px-6 sm:pt-16 xl:px-8 2xl:px-10">
          <h1 id="vue-ensemble" className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">
            {fr.admin.overview.title}
          </h1>
          <p className="max-w-[24rem] text-[0.9375rem] text-pretty sm:text-base">{intro}</p>
          {aside}
        </div>
        <div className="relative px-4 pt-4 pb-4 sm:px-6 xl:px-8 2xl:px-10">
          <AdminTabs set="overview" current={current} />
        </div>
      </CityHead>
    </div>
  );
}
