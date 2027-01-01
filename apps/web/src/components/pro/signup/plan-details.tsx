import type { PlanGains } from "@menao/core";
import { Check, ChevronDown } from "lucide-react";
import { GroupTape } from "@/components/pro-landing/plans/plan-cells";
import { fr } from "@/i18n/fr";
import "@/components/pro-landing/plans/plan-table.css";
import "./plan-details.css";

const t = fr.pro.landing.reveal.details;

/** Une phrase simple par fonction : la nôtre, sinon celle de la base. */
const explain = (label: string, detail: string | null) =>
  (t.explain as Record<string, string>)[label] ?? detail;

/**
 * Tout ce que comprend une formule, expliqué à quelqu'un qui découvre MENAO (F-507) : d'abord ce
 * qu'elle ajoute à la précédente, puis ce qu'elle en reprend, replié. Lu en base (`plan_features`).
 */
export function PlanDetails({
  plan,
  previous,
  contents,
}: {
  plan: string;
  /** Formule juste en dessous ; null pour la première. */
  previous: string | null;
  contents: PlanGains;
}) {
  return (
    <div className="pd">
      {previous && <h3 className="pd-title">{t.adds(plan, previous)}</h3>}
      <Groups groups={contents.added} />
      {previous && contents.kept.length > 0 && (
        <details className="pd-kept">
          <summary>
            <span>
              {t.kept(
                previous,
                contents.kept.reduce((n, g) => n + g.items.length, 0),
              )}
            </span>
            <ChevronDown aria-hidden="true" />
          </summary>
          <Groups groups={contents.kept} />
        </details>
      )}
    </div>
  );
}

function Groups({ groups }: { groups: PlanGains["added"] }) {
  return (
    <div className="pd-groups">
      {groups.map((group) => (
        <section key={group.categorie} aria-label={group.categorie}>
          <h4>
            <GroupTape name={group.categorie} />
          </h4>
          <ul>
            {group.items.map((item) => {
              const text = explain(item.label, item.detail);
              return (
                <li key={item.label}>
                  <Check aria-hidden="true" strokeWidth={3} />
                  <span>
                    <b>{item.label}</b>
                    {item.value && <span className="pd-value">{item.value}</span>}
                    {text && <span className="pd-text">{text}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
