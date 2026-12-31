"use client";

import {
  annualPriceCents,
  monthlyEquivalentCents,
  type PlanComparison,
  type PlanFeatureCell,
} from "@menao/core";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import type { ComparedPlan } from "../plan-comparison";
import { PencilTick } from "./pencil";
import { CellValue, GroupTape, PlanButton } from "./plan-cells";

const t = fr.pro.landing;
const c = t.compare;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const price = (cents: number) => euros.format(cents / 100);

/** Un libellé au milieu d'une phrase : minuscule au début, sauf pour un nom (Manon, MENAO). */
const inSentence = (label: string) =>
  /^(Manon\b|\p{Lu}{2})/u.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);

/** Téléphone : onglets par formule (la recommandée d'office), ce qui change, puis le commun. */
export function PlanList({
  plans,
  recIndex,
  groups,
  common,
  priced,
}: {
  plans: ComparedPlan[];
  recIndex: number;
  groups: PlanComparison;
  common: { libelle: string; detail: string | null }[];
  priced: boolean;
}) {
  const [selected, setSelected] = useState(Math.max(recIndex, 0));
  const [allGroups, setAllGroups] = useState(false);
  const [allCommon, setAllCommon] = useState(false);
  const plan = plans[selected];
  if (!plan) return null;
  const base = plans[0];
  const strong = selected === recIndex;
  const shown = allGroups ? groups : groups.slice(0, 3);

  const note = (cells: PlanFeatureCell[]): string | null => {
    const mine = cells[selected];
    if (!mine) return null;
    if (mine.kind === "absent") {
      const next = cells.findIndex((cell, i) => i > selected && cell.kind !== "absent");
      const other = plans[next];
      return other ? c.withPlan(other.nom) : null;
    }
    const ref = cells[0];
    if (selected === 0 || !base || !ref) return null;
    if (ref.kind === "absent") return c.notInPlan(base.nom);
    if (ref.kind === "texte" && (mine.kind !== "texte" || mine.text !== ref.text)) {
      return c.inPlan(base.nom, ref.text);
    }
    return null;
  };

  return (
    <div className="pl-list">
      <div role="group" aria-label={c.planTabs} className="pl-tabs">
        {plans.map((p, i) => (
          <button
            key={p.code}
            type="button"
            aria-pressed={i === selected}
            onClick={() => setSelected(i)}
            className="enamel"
          >
            {p.nom} {priced && <span>{price(p.monthlyCents)}</span>}
          </button>
        ))}
      </div>

      <div className="pl-sheet">
        <b className="pl-plan">
          {plan.nom}
          {priced && ` · ${price(plan.monthlyCents)} ${t.perMonth}`}
        </b>
        <span className="pl-pitch">
          {[
            plan.accroche,
            priced && c.yearly(price(monthlyEquivalentCents(annualPriceCents(plan.monthlyCents)))),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {shown.map((group) => (
          <section key={group.categorie} aria-label={group.categorie} className="pl-group">
            <h4>
              <GroupTape name={group.categorie} />
            </h4>
            <ul>
              {group.items.map((item, line) => {
                const cell = item.cells[selected] ?? { kind: "absent" as const };
                const other = note(item.cells);
                return (
                  <li key={item.libelle} data-absent={cell.kind === "absent" || undefined}>
                    <span>
                      <span className="pl-feature">{item.libelle}</span>
                      {other && <span className="pl-other">{other}</span>}
                    </span>
                    <span>
                      <CellValue cell={cell} strong={strong} n={line} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {groups.length > 3 && (
          <button
            type="button"
            aria-expanded={allGroups}
            onClick={() => setAllGroups(!allGroups)}
            className="pl-more"
          >
            {allGroups ? c.less : c.moreGroups(groups.length - 3)}
            <ChevronDown aria-hidden="true" strokeWidth={2.2} />
          </button>
        )}
        <div className="pl-action">
          <PlanButton plan={plan} strong={strong} />
        </div>
      </div>

      {common.length > 0 && (
        <section aria-label={c.commonTitle} className="pl-sheet">
          <h4 className="pl-common">{c.commonTitle}</h4>
          {allCommon ? (
            <ul className="pl-all">
              {common.map((item, i) => (
                <li key={item.libelle}>
                  <PencilTick n={i} />
                  {item.libelle}
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {c.commonLead(common.length)}{" "}
              {common
                .slice(0, 6)
                .map((item, i) => (i === 0 ? item.libelle : inSentence(item.libelle)))
                .join(", ")}
              …
            </p>
          )}
          <button
            type="button"
            aria-expanded={allCommon}
            onClick={() => setAllCommon(!allCommon)}
            className="pl-more"
          >
            {allCommon ? c.less : c.commonShowAll(common.length)}
            <ChevronDown aria-hidden="true" strokeWidth={2.2} />
          </button>
        </section>
      )}
    </div>
  );
}
