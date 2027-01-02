"use client";

import { useEffect, useRef, useState } from "react";
import { demoLineCents, demoLinesCents } from "@menao/core";
import { SOFTWARE_PAGE } from "@/content/logiciel";
import { formatEuros } from "@/lib/format";
import { calm, useCounted, useSeenOnce } from "./motion";

const t = SOFTWARE_PAGE.dictation;
const WORD_MS = 125;

/** Une phrase dite sur le chantier, et les lignes du devis qui se remplissent : un métier au choix. */
export function Dictation() {
  const [trade, setTrade] = useState(0);
  const { quote, said, lines } = t.trades[trade]!;
  const words = said.split(" ");
  const [heard, setHeard] = useState(words.length);
  const speaking = heard < words.length;
  const written = Math.floor((heard / words.length) * lines.length);
  const total = useCounted(demoLinesCents(lines.slice(0, written)));
  const book = useRef<HTMLDivElement>(null);

  const dictate = (index: number) => {
    setTrade(index);
    setHeard(calm() ? t.trades[index]!.said.split(" ").length : 0);
  };
  useSeenOnce(book, () => dictate(trade));
  useEffect(() => {
    if (!speaking) return;
    const timer = setTimeout(() => setHeard(heard + 1), WORD_MS);
    return () => clearTimeout(timer);
  }, [heard, speaking]);

  return (
    <div className="cadre metiers">
      <div>
        <h2>{t.title}</h2>
        <p className="chapo">{t.text}</p>
        <div className="noms">
          {t.trades.map((item, i) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={i === trade}
              onClick={() => dictate(i)}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>
      <div ref={book} className={`carnet ${speaking ? "parle" : ""}`}>
        <div className="voix">
          <button
            type="button"
            className="micro"
            aria-label={t.replay}
            onClick={() => dictate(trade)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
            </svg>
          </button>
          <p>
            {words.map((word, i) => (
              <span key={`${trade}-${i}`} className={i < heard ? "dit-m" : undefined}>
                {word}{" "}
              </span>
            ))}
          </p>
        </div>
        <div className="devis">
          <p className="devis-t">
            <b>{quote}</b>
            <span>{t.draft}</span>
          </p>
          <ul>
            {lines.map((line, i) => (
              <li key={line.label} className={i < written ? "la" : undefined}>
                <b>{line.label}</b>
                <em>{formatEuros(demoLineCents(line))}</em>
                <small>
                  {line.quantity.toLocaleString("fr-FR")} {line.unit} × {formatEuros(line.cents)}
                </small>
              </li>
            ))}
          </ul>
          <p className="devis-s">
            <span>{SOFTWARE_PAGE.total}</span>
            <b>{formatEuros(total)}</b>
          </p>
        </div>
      </div>
    </div>
  );
}
