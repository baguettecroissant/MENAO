"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { TRADE_VISUALS } from "../site/trade-visuals";
import { onNeed, readNeed } from "./need";

const t = fr.home;
/** Raccourcis vers la recherche (F-01). */
const SHORTCUTS = ["electricien", "plombier", "macon", "peintre", "terrassier"] as const;

/** Raccourcis sous la recherche : celui du métier reconnu s'allume pendant qu'on écrit. */
export function TradePills() {
  const list = useRef<HTMLUListElement>(null);
  const [lit, setLit] = useState<string | null>(null);
  useEffect(() => {
    const follow = () => setLit(readNeed().trade);
    follow();
    return onNeed(follow);
  }, []);
  // Hors de vue sur téléphone : la rangée glisse jusqu'à lui, sans bouger la page.
  useEffect(() => {
    const row = list.current;
    const pill = row?.querySelector<HTMLElement>("[data-lit]");
    if (!row || !pill || row.scrollWidth <= row.clientWidth) return;
    const left = pill.offsetLeft - row.offsetLeft - 20;
    row.scrollTo({ left, behavior: "smooth" });
  }, [lit]);
  return (
    <ul ref={list} aria-label={t.shortcuts} className="qp">
      {SHORTCUTS.map((code) => {
        const Icon = TRADE_VISUALS[code]!.icon;
        return (
          <li key={code}>
            <Link
              href={`/recherche?metier=${code}` as AnyRoute}
              data-lit={lit === code ? "" : undefined}
            >
              <Icon aria-hidden="true" />
              {fr.tradeDomains[code]!.label}
            </Link>
          </li>
        );
      })}
      <li>
        <Link href="/recherche" aria-label={t.moreTrades}>
          …
        </Link>
      </li>
    </ul>
  );
}
