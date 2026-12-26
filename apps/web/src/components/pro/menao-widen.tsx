"use client";

import { Search } from "lucide-react";
import { fr } from "@/i18n/fr";

const t = fr.pro.library.catalogue;

/** Sous les réponses d'une recherche : la même, dans les métiers que l'entreprise ne suit pas. */
export function WidenSearch({
  widen,
  widening,
  className = "",
}: {
  widen: (() => void) | null;
  widening: boolean;
  className?: string;
}) {
  if (!widen && !widening) return null;
  return (
    <button
      type="button"
      onClick={() => widen?.()}
      aria-disabled={widening || undefined}
      className={`flex min-h-12 w-full items-center justify-center gap-2 px-4 text-sm font-semibold text-primary-strong hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none focus-visible:ring-inset aria-disabled:text-muted-foreground ${className}`}
    >
      <Search aria-hidden="true" className="size-4" />
      <span aria-live="polite">{widening ? t.widening : t.widen}</span>
    </button>
  );
}
