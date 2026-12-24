import type { CSSProperties } from "react";
import { frenchSpacing } from "@/lib/site/typography";
import "./tape-steps.css";

/** Étapes le long d'un mètre qui se déroule au défilement : couché sur grand écran, debout ailleurs. */
export function TapeSteps({
  items,
}: {
  items: readonly { readonly title: string; readonly text: string }[];
}) {
  return (
    <div className="ts-block" style={{ "--count": items.length } as CSSProperties}>
      <div aria-hidden="true" className="ts-slot">
        <div className="ts-tape">
          <span className="ts-figures">
            {items.map((item, i) => (
              <b key={item.title}>{i + 1}</b>
            ))}
          </span>
        </div>
      </div>
      <ol className="ts-list">
        {items.map((item, i) => (
          <li key={item.title} className="ts-step">
            <span aria-hidden="true" className="ts-mark">
              {i + 1}
            </span>
            <h3 className="text-xl leading-tight font-bold tracking-tight text-balance lg:text-2xl">
              {frenchSpacing(item.title)}
            </h3>
            <p className="mt-2 text-[1.0625rem] leading-relaxed text-pretty text-label">
              {frenchSpacing(item.text)}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
