import { useId } from "react";
import { LOGO_SYMBOL, LOGO_WORDMARK } from "./logo-paths";

/**
 * Logo officiel MENAO (version de Mickaël, ADR 0493) : un toit au-dessus d'un sourire,
 * en dégradé bleu horizontal, suivi du mot « menao » dessiné (pas une police).
 */
export function LogoMark({
  className = "size-7",
  tone = "brand",
}: {
  className?: string;
  tone?: "brand" | "white";
}) {
  const id = useId();
  const g = LOGO_SYMBOL.gradient;
  const stroke = tone === "white" ? "#ffffff" : `url(#${id})`;
  return (
    <svg viewBox={LOGO_SYMBOL.viewBox} fill="none" aria-hidden="true" className={className}>
      {tone === "brand" && (
        <defs>
          <linearGradient id={id} x1={g.x1} y1="0" x2={g.x2} y2="0" gradientUnits="userSpaceOnUse">
            <stop stopColor={g.from} />
            <stop offset="1" stopColor={g.to} />
          </linearGradient>
        </defs>
      )}
      <path
        d={LOGO_SYMBOL.roof}
        stroke={stroke}
        strokeWidth={LOGO_SYMBOL.roofWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={LOGO_SYMBOL.smile}
        stroke={stroke}
        strokeWidth={LOGO_SYMBOL.smileWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Mot « menao » du logo, à la couleur du texte (currentColor), haut de 1em par défaut. */
export function LogoWordmark({ className = "h-[1em] w-auto" }: { className?: string }) {
  return (
    <svg
      viewBox={LOGO_WORDMARK.viewBox}
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d={LOGO_WORDMARK.d} />
    </svg>
  );
}

export function Logo({
  tone = "brand",
  className = "",
}: {
  tone?: "brand" | "white";
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label="MENAO"
      className={`inline-flex items-center gap-[0.32em] leading-none ${className.includes("text-[") ? "" : "text-[1.5rem]"} ${className}`}
    >
      <LogoMark tone={tone} className="h-[1.1em] w-auto shrink-0" />
      <span className={`inline-flex ${tone === "white" ? "text-white" : "text-foreground"}`}>
        <LogoWordmark className="h-[0.7em] w-auto" />
      </span>
    </span>
  );
}
