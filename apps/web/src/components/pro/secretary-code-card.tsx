"use client";

import { Check, Copy, Phone } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { fr } from "@/i18n/fr";

const tl = fr.pro.secretaryPage.line;
const primary =
  "inline-flex min-h-[3.375rem] w-full items-center justify-center gap-2.5 rounded-pill bg-primary px-5 text-base font-bold text-primary-foreground hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none";
const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-pill px-4 text-sm font-semibold text-label hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

export type Device = "iphone" | "android" | "ordinateur";

function readDevice(): Device {
  const agent = navigator.userAgent;
  // Un iPad se présente comme un Mac : il ne compose pas de code, le QR code lui convient.
  if (/iPhone|iPod/.test(agent)) return "iphone";
  if (/Android/.test(agent) && window.matchMedia("(pointer: coarse)").matches) return "android";
  return "ordinateur";
}
const never = () => () => undefined;

/** Appareil de l'artisan ; « ordinateur » pendant le rendu du serveur. */
export function useDevice(): Device {
  return useSyncExternalStore(never, readDevice, () => "ordinateur" as const);
}

/**
 * Code de renvoi à composer (F-424, ADR 0592). Android ouvre le clavier avec le code ; l'iPhone
 * refuse les codes à « * » et « # » venus d'une page : on le copie, avec la marche à suivre.
 */
export function CodeCard({
  code,
  href,
  device,
  dialLabel,
  operators = false,
  guide = true,
}: {
  code: string;
  href: string;
  device: Device;
  /** Bouton qui ouvre le clavier (Android). */
  dialLabel: string;
  operators?: boolean;
  /** Marche à suivre sur iPhone : une seule fois quand deux codes se suivent. */
  guide?: boolean;
}) {
  const [copied, setCopied] = useState<"oui" | "non" | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("oui");
    } catch {
      setCopied("non");
    }
  }

  const copyLabel = copied === "oui" ? tl.codeCopied : tl.copyCode;
  const CopyIcon = copied === "oui" ? Check : Copy;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col items-center gap-2.5 rounded-[1.5rem] bg-foreground p-[1.375rem] text-center">
        <span className="text-[0.8125rem] font-semibold text-primary-soft">{tl.codeLabel}</span>
        <span
          className={`font-bold tracking-[0.02em] break-all text-primary-foreground tabular-nums select-all ${code.length > 10 && device !== "ordinateur" ? "text-[1.375rem]" : "text-[1.75rem]"}`}
        >
          {code}
        </span>
        {operators && (
          <span className="text-[0.8125rem] text-primary-soft">{tl.codeOperators}</span>
        )}
      </div>
      {device === "android" ? (
        <>
          <a href={href} className={primary}>
            <Phone aria-hidden="true" className="size-[1.125rem]" />
            {dialLabel}
          </a>
          <button type="button" onClick={() => void copy()} className={secondary}>
            <CopyIcon aria-hidden="true" className="size-4" />
            {copyLabel}
          </button>
        </>
      ) : device === "iphone" ? (
        <>
          <button type="button" onClick={() => void copy()} className={primary}>
            <CopyIcon aria-hidden="true" className="size-[1.125rem]" />
            {copyLabel}
          </button>
          {guide && (
            <ol className="flex flex-col gap-2.5 rounded-[1.25rem] bg-surface p-4">
              {tl.iphoneSteps.map((step, index) => (
                <li key={step} className="flex gap-3 text-sm leading-[1.45]">
                  <span
                    aria-hidden="true"
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary-strong"
                  >
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          )}
        </>
      ) : null}
      <p role="status" className={copied === "non" ? "text-sm text-danger" : "sr-only"}>
        {copied === "non" ? tl.copyFailed : copied === "oui" ? tl.codeCopied : ""}
      </p>
    </div>
  );
}
