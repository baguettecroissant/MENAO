"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/brand/logo";
import { useSearchBridge, type UnderstoodRow } from "@/components/project/search-bridge";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.search.page;
const u = t.understanding;

/** Métier reconnu dans le navigateur dès les premiers mots, avant la réponse de MENAO. */
function useGuessedTrade(text: string): string | null {
  const [guess, setGuess] = useState<{ text: string; trade: string | null }>({
    text: "",
    trade: null,
  });
  useEffect(() => {
    if (!text) return;
    let current = true;
    void import("@/components/home-decors/guess-trade").then(({ guessTrade }) => {
      if (current) setGuess({ text, trade: guessTrade(text) });
    });
    return () => {
      current = false;
    };
  }, [text]);
  const code = text ? guess.trade : null;
  return code ? (fr.tradeDomains[code]?.label ?? null) : null;
}

/** Les quatre lignes de la fiche : la surface complète la pièce ; ce qui manque reste vide. */
function sheet(live: UnderstoodRow[], trade: string | null): UnderstoodRow[] {
  const of = (key: string) => live.find((row) => row.key === key)?.value ?? "";
  const place = [of(u.room), of(u.surface)].filter(Boolean).join(", ");
  return [
    { key: u.trade, value: of(u.trade) || (trade ?? "") },
    { key: u.city, value: of(u.city) },
    { key: of(u.room) || !of(u.surface) ? u.room : u.surface, value: place },
    { key: u.timing, value: of(u.timing) },
  ];
}

/**
 * « Ce que MENAO comprend » (F-271, ADR 0467), sur l'écran du téléphone posé sur la table : l'aperçu
 * de l'exemple choisi, puis ce qu'on écrit et la fiche qui se remplit en face.
 */
export function UnderstoodScreen() {
  const bridge = useSearchBridge();
  const live = bridge?.understood ?? [];
  const draft = bridge?.draft.trim() ?? "";
  const trade = useGuessedTrade(draft);
  const { items } = t.examples;
  const example = draft
    ? items.find((item) => item.text === draft)
    : (items[bridge?.example ?? 0] ?? items[0]);
  const words = draft || example?.text;
  const rows =
    example && !live.length
      ? example.rows.map(([key, value]) => ({ key, value }))
      : sheet(live, trade);

  return (
    <section aria-labelledby="menao-comprend" className="us-screen">
      <div className="us-face">
        <div aria-hidden="true" className="us-status">
          <span>9:41</span>
          <i />
          <svg viewBox="0 0 66 14" fill="currentColor">
            <path d="M0 9.5h3v3H0zM5 7h3v5.5H5zM10 4.2h3v8.3h-3zM15 1.5h3v11h-3z" />
            <path d="M32 2.2c2.9 0 5.5 1.1 7.5 3l-1.5 1.6a8.7 8.7 0 0 0-12 0l-1.5-1.6a10.9 10.9 0 0 1 7.5-3Zm0 4.3c1.7 0 3.3.7 4.5 1.8l-1.6 1.6a4.2 4.2 0 0 0-5.8 0l-1.6-1.6A6.5 6.5 0 0 1 32 6.5Zm0 4.2 1.6 1.3-1.6 1.5-1.6-1.5Z" />
            <rect x="46" y="1.5" width="17" height="10.5" rx="3" opacity=".35" />
            <rect x="47.5" y="3" width="12" height="7.5" rx="1.8" />
          </svg>
        </div>
        <div className="us-head">
          <LogoMark className="us-logo" />
          {!draft && <span>{u.preview}</span>}
        </div>
        {words && (
          <p aria-hidden="true" className="us-words">
            <span>{frenchSpacing(words)}</span>
          </p>
        )}
        <h2 id="menao-comprend">{u.title}</h2>
        <ul aria-live="polite" className="us-rows">
          {rows.map((row, i) => (
            <li key={`${i}-${row.value}`} data-known={row.value ? "" : undefined}>
              <span>{row.key}</span>
              <b>{row.value ? frenchSpacing(row.value) : <i aria-hidden="true" />}</b>
              <Check aria-hidden="true" strokeWidth={3.5} />
            </li>
          ))}
        </ul>
        <p className="us-note">{frenchSpacing(u.note)}</p>
      </div>
    </section>
  );
}
