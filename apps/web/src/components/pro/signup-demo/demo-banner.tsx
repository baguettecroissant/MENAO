"use client";

import { ChevronDown, Eye, Layers, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.signupDemo;

const START = "/pro/onboarding/demonstration";
const QUIT = "/pro/onboarding/demonstration/quitter";
const ring = "focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";

/**
 * Bandeau orange de l'inscription de démonstration (F-339, ADR 0522), au-dessus de la barre du haut :
 * recommencer, aller à une étape, quitter. « Recommencer » et « Quitter » changent le cookie :
 * liens simples, la page se recharge en entier.
 */
export function SignupDemoBanner() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const row =
    "flex min-h-[2.875rem] items-center gap-2.5 px-4 text-[0.90625rem] font-semibold hover:bg-background focus-visible:bg-background focus-visible:outline-none";
  return (
    <div
      ref={box}
      role="region"
      aria-label={t.banner}
      className="relative bg-example text-primary-foreground"
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls="menu-demonstration"
        onClick={() => setOpen((value) => !value)}
        className={`flex h-10 w-full items-center gap-2 px-4 text-left text-sm font-semibold ring-inset sm:hidden ${ring}`}
      >
        <Eye aria-hidden="true" className="size-[1.0625rem] shrink-0" />
        <span className="flex-1">{t.banner}</span>
        <span className="sr-only">{t.menu}</span>
        <ChevronDown
          aria-hidden="true"
          className={`size-[1.0625rem] shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <nav
          id="menu-demonstration"
          aria-label={t.menu}
          className="absolute top-[calc(100%+0.375rem)] right-3 z-40 flex w-[16.375rem] flex-col divide-y divide-border overflow-hidden rounded-[1.125rem] bg-surface text-foreground shadow-raised sm:hidden"
        >
          <a href={START} className={row}>
            <RotateCcw aria-hidden="true" className="size-[1.0625rem] shrink-0 text-example" />
            {t.restart}
          </a>
          <Link href={"/pro/onboarding" as AnyRoute} onClick={() => setOpen(false)} className={row}>
            <Layers aria-hidden="true" className="size-[1.0625rem] shrink-0 text-example" />
            {t.steps}
          </Link>
          <a href={QUIT} className={row}>
            <X aria-hidden="true" className="size-[1.0625rem] shrink-0 text-example" />
            {t.quit}
          </a>
        </nav>
      )}
      <div className="mx-auto hidden h-10 max-w-6xl items-center gap-5 px-6 text-sm font-semibold sm:flex">
        <Eye aria-hidden="true" className="size-[1.0625rem] shrink-0" />
        <span className="flex-1">{t.banner}</span>
        <a
          href={START}
          className={`inline-flex items-center gap-1.5 rounded-sm underline-offset-4 hover:underline ${ring}`}
        >
          <RotateCcw aria-hidden="true" className="size-4" />
          {t.restartShort}
        </a>
        <a
          href={QUIT}
          className={`inline-flex items-center gap-1.5 rounded-sm underline-offset-4 hover:underline ${ring}`}
        >
          <X aria-hidden="true" className="size-4" />
          {t.quitShort}
        </a>
      </div>
    </div>
  );
}
