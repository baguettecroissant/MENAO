import type { ComponentType, CSSProperties } from "react";
import { Headline } from "@/components/pro-landing/headline";
import { frenchSpacing } from "@/lib/site/typography";
import "../tape-steps.css";
import "./pro.css";

/** Les étapes d'une fonction : le mètre se tire un peu plus à chacune, et l'outil se montre à côté. */
export function FeatureSteps({
  id,
  title,
  steps,
  demos,
}: {
  id: string;
  title: string;
  steps: readonly { readonly title: string; readonly text: string }[];
  demos: readonly ComponentType[];
}) {
  return (
    <section aria-labelledby={id} className="sd-wrap pt-20 lg:pt-36">
      <Headline id={id} title={title} />
      <ol className="fs-list">
        {steps.map((step, i) => {
          const Demo = demos[i];
          return (
            <li key={step.title} className="fs-step">
              <div className="fs-text">
                <span
                  aria-hidden="true"
                  className="fs-tape"
                  style={{ "--units": i + 1, "--count": steps.length } as CSSProperties}
                >
                  {Array.from({ length: i + 1 }, (_, n) => (
                    <b key={n}>{n + 1}</b>
                  ))}
                </span>
                <h3 className="text-[1.75rem] leading-[1.06] font-bold tracking-[-0.03em] text-balance lg:text-[clamp(2.25rem,2.9vw,3.25rem)]">
                  {frenchSpacing(step.title)}
                </h3>
                <p className="text-[1.0625rem] leading-relaxed text-pretty text-label lg:text-xl lg:leading-relaxed">
                  {frenchSpacing(step.text)}
                </p>
              </div>
              {Demo && <Demo />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
