import { annualPriceCents, monthlyEquivalentCents, type PlanComparison } from "@menao/core";
import { fr } from "@/i18n/fr";
import pince from "../../site-decors/partners/assets/pince.avif";
import type { ComparedPlan } from "../plan-comparison";
import { CellValue, GroupTape, PlanButton } from "./plan-cells";
import "./plan-table.css";

const t = fr.pro.landing;
const c = t.compare;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const price = (cents: number) => euros.format(cents / 100);

/**
 * Tableau pour ordinateur (ADR 0368, F-348) : une grande feuille tenue par une pince, les noms sur
 * leurs plaques, qui restent en vue, et la colonne recommandée passée au surligneur. Toutes les
 * lignes, par rubrique.
 */
export function PlanTable({
  plans,
  recIndex,
  groups,
  diffCount,
  commonCount,
  priced,
}: {
  plans: ComparedPlan[];
  recIndex: number;
  groups: PlanComparison;
  diffCount: number;
  commonCount: number;
  priced: boolean;
}) {
  const marked = (i: number) => (i === recIndex ? true : undefined);
  return (
    <div className="pt-paper">
      <span aria-hidden="true" className="pt-under" />
      {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
      <img
        src={pince.src}
        alt=""
        width={560}
        height={280}
        loading="lazy"
        decoding="async"
        className="pt-clip"
      />
      <h3 className="fo-title">{c.detailTitle}</h3>
      <table>
        <caption className="sr-only">{c.caption}</caption>
        <colgroup>
          <col />
          {plans.map((plan, i) => (
            <col
              key={plan.code}
              className={i === recIndex ? "w-[13.5rem] xl:w-[16.5rem]" : "w-[11.5rem] xl:w-[14rem]"}
            />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">{c.feature}</span>
            </th>
            {plans.map((plan, i) => (
              <th key={plan.code} scope="col" data-marked={marked(i)}>
                <span className="enamel pt-name">{plan.nom}</span>
                {priced && (
                  <span className="pt-price">
                    <b>{price(plan.monthlyCents)}</b> {t.perMonth}
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="pt-intro">
            <td>
              <span className="pt-summary">{c.summary(diffCount, commonCount)}</span>
              <span className="pt-legend">
                <span>
                  <CellValue cell={{ kind: "inclus" }} strong={false} />
                  {c.included}
                </span>
                <span>
                  <span aria-hidden="true" className="pt-value pt-absent">
                    —
                  </span>
                  {c.notIncluded}
                </span>
              </span>
            </td>
            {plans.map((plan, i) => (
              <td key={plan.code} data-marked={marked(i)}>
                {i === recIndex && <span className="pc-label pt-label">{c.recommendedBadge}</span>}
                <span className="pt-pitch">{plan.accroche}</span>
                {priced && (
                  <span className="pt-pitch">
                    {c.yearly(price(monthlyEquivalentCents(annualPriceCents(plan.monthlyCents))))}
                  </span>
                )}
                <PlanButton plan={plan} strong={i === recIndex} />
              </td>
            ))}
          </tr>
        </tbody>
        {groups.map((group) => (
          <tbody key={group.categorie}>
            <tr className="pt-group">
              <th scope="colgroup">
                <GroupTape name={group.categorie} />
              </th>
              {plans.map((plan, i) => (
                <td key={plan.code} data-marked={marked(i)} />
              ))}
            </tr>
            {group.items.map((item, line) => (
              <tr key={item.libelle} className="pt-line">
                <th scope="row">
                  <span className="pt-feature">{item.libelle}</span>
                  {item.detail && <span className="pt-detail">{item.detail}</span>}
                </th>
                {item.cells.map((cell, i) => (
                  <td key={plans[i]?.code ?? i} data-marked={marked(i)}>
                    <CellValue cell={cell} strong={i === recIndex} n={line + i} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
        <tbody>
          <tr className="pt-end">
            <td>{c.footer}</td>
            {plans.map((plan, i) => (
              <td key={plan.code} data-marked={marked(i)}>
                <PlanButton plan={plan} strong={i === recIndex} />
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
