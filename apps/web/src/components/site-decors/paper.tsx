"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { LogoMark } from "../brand/logo";
import "../pro-landing/landing.css";
import pince from "./partners/assets/pince.avif";
import "./paper.css";

/** Des feuilles tenues par une pince en laiton, accrochées au mur : on écrit sur la première. */
export function ClipBoard({ children }: { children: ReactNode }) {
  return (
    <div data-solid="" className="pp-stack">
      {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
      <img
        src={pince.src}
        alt=""
        width={560}
        height={280}
        loading="lazy"
        decoding="async"
        className="pp-clip"
      />
      <div className="pp-sheet">{children}</div>
    </div>
  );
}

/** Une fois la feuille envoyée, le tampon MENAO tombe dessus, avec la réponse. */
export function Stamped({ children }: { children: ReactNode }) {
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => node.current?.focus(), []);
  return (
    <div ref={node} role="status" tabIndex={-1} data-view="on" className="pp-done">
      <span aria-hidden="true" className="pl-stamp pp-seal">
        <LogoMark tone="white" className="w-[52%]" />
      </span>
      <p>{children}</p>
    </div>
  );
}
