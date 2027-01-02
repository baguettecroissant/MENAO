"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { AnyRoute } from "@/lib/route";
import murPetit from "../assets/mur-metiers-petit.avif";
import mur from "../assets/mur-metiers.avif";
import { House, type Trade } from "./house";
import { HOUSES } from "./houses";
import "./trade-wall.css";

/**
 * Tous les métiers sur un mur de façades niçoises (F-03) : une maison par métier, autour du titre.
 * Les portes s'ouvrent en vague à l'arrivée sur la page, puis à mesure qu'elles entrent à l'écran.
 */
export function TradeWall({
  label,
  trades,
  children,
}: {
  label: string;
  trades: readonly Trade[];
  children: ReactNode;
}) {
  const list = useRef<HTMLUListElement>(null);
  const housed = trades.filter(({ code }) => HOUSES[code]);
  // Un métier ajouté au catalogue sans maison garde son lien, sous le mur.
  const others = trades.filter(({ code }) => !HOUSES[code]);

  useEffect(() => {
    const doors = [...list.current!.querySelectorAll<HTMLElement>(".tw-house")];
    let first = true;
    const watch = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((entry) => entry.isIntersecting);
        seen.forEach(({ target }, i) => {
          const door = target as HTMLElement;
          door.style.setProperty("--wait", `${first ? 350 + i * 130 : i * 90}ms`);
          door.dataset.open = "";
          watch.unobserve(door);
        });
        first = false;
      },
      { threshold: 0.3 },
    );
    doors.forEach((door) => watch.observe(door));
    return () => watch.disconnect();
  }, []);

  return (
    <>
      <div className="tw-wall" data-head="ink">
        <div className="tw-title" data-edge-top="#f4dcba">
          <picture>
            <source media="(min-width: 64rem)" srcSet={mur.src} />
            <img src={murPetit.src} alt="" fetchPriority="high" className="tw-plain" />
          </picture>
          <div className="tw-text">{children}</div>
        </div>
        <ul ref={list} role="list" aria-label={label} className="tw-list">
          {housed.map((trade) => (
            <li
              key={trade.code}
              className="ds-house tw-house"
              data-edge-top={HOUSES[trade.code]!.top}
              style={{ "--front": `url(${HOUSES[trade.code]!.front.src})` } as CSSProperties}
            >
              <House trade={trade} />
            </li>
          ))}
        </ul>
      </div>
      {others.length > 0 && (
        <p className="flex flex-wrap justify-center gap-3 p-8">
          {others.map((trade) => (
            <Link key={trade.code} href={`/${trade.code}` as AnyRoute} className="ds-all">
              {trade.label}
            </Link>
          ))}
        </p>
      )}
    </>
  );
}
