"use client";

import { useState } from "react";
import { SOFTWARE_PAGE } from "@/content/logiciel";

const t = SOFTWARE_PAGE.manon;

/** Quatre demandes à Manon, et ce qu'elle répond. */
export function AskManon() {
  const [asked, setAsked] = useState<number | null>(null);
  const index = asked ?? 0;
  const { ask, answer, lines, quote } = t.asks[index]!;
  return (
    <div className="manon-d">
      <div key={index} className={`bulles ${asked === null ? "" : "entre"}`} aria-live="polite">
        <p className="moi">{ask}</p>
        <div className="elle">
          {answer}
          {lines && (
            <ul>
              {lines.map(([label, amount]) => (
                <li key={label}>
                  {label}
                  <b>{amount}</b>
                </li>
              ))}
            </ul>
          )}
          {quote && <blockquote>{quote}</blockquote>}
        </div>
      </div>
      <div className="puces">
        {t.asks.map((a, i) => (
          <button key={a.ask} type="button" aria-pressed={i === index} onClick={() => setAsked(i)}>
            {a.ask}
          </button>
        ))}
      </div>
    </div>
  );
}
