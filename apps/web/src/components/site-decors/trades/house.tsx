import Link from "next/link";
import type { AnyRoute } from "@/lib/route";
import { HOUSES } from "./houses";
import "../enamel.css";
import "./house.css";

export type Trade = { code: string; label: string; detail?: string };

/** Les deux battants de la porte : deux morceaux de la façade, déjà chargée. */
export function Leaves({ src }: { src: string }) {
  return (["left", "right"] as const).map((leaf) => (
    <span key={leaf} className="ds-leaf" data-side={leaf}>
      {/* eslint-disable-next-line @next/next/no-img-element -- la façade, déjà chargée */}
      <img src={src} alt="" decoding="async" className="ds-wood" />
    </span>
  ));
}

/**
 * Une maison par métier (F-02) : la plaque porte son nom, et sa porte s'ouvre sur l'artisan au
 * travail. Elle mène à la page du métier.
 */
export function House({ trade }: { trade: Trade }) {
  const { front, inside } = HOUSES[trade.code]!;
  return (
    <Link href={`/${trade.code}` as AnyRoute} className="ds-link">
      {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
      <img
        src={front.src}
        alt=""
        width={1024}
        height={1536}
        decoding="async"
        className="ds-front"
      />
      <span aria-hidden="true" className="ds-way">
        {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
        <img src={inside.src} alt="" decoding="async" className="ds-inside" />
        <Leaves src={front.src} />
      </span>
      <span className="enamel ds-plaque">
        {trade.label}
        {trade.detail && <small>{trade.detail}</small>}
      </span>
    </Link>
  );
}
