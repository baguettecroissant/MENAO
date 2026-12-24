"use client";

import { useSearchBridge } from "@/components/project/search-bridge";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.search.page.examples;

/** « Essayez un exemple » (F-271, ADR 0467) : remplit la saisie, sur grand écran. */
export function SearchExamples() {
  const bridge = useSearchBridge();
  return (
    <section aria-labelledby="essayez-exemple" className="rh-examples">
      <h2 id="essayez-exemple">{t.title}</h2>
      <ul>
        {t.items.map((item, i) => (
          <li key={item.label}>
            <button
              type="button"
              aria-pressed={bridge?.draft.trim() === item.text}
              onClick={() => {
                bridge?.setExample(i);
                bridge?.fill({ text: item.text });
              }}
            >
              {frenchSpacing(item.label)}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
