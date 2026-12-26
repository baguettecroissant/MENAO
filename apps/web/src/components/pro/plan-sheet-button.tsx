"use client";

import { Download, Layers, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { fr } from "@/i18n/fr";

const t = fr.pro.tenders.plan.sheet;

/**
 * Plan métré en PDF (F-386, ADR 0555) : fabriqué dans le navigateur à partir du plan d'origine,
 * puis téléchargé.
 */
export function PlanSheetButton({ tenderId }: { tenderId: string }) {
  const [state, setState] = useState<"idle" | "working" | "empty" | "error">("idle");
  const working = state === "working";

  async function download() {
    setState("working");
    try {
      const { buildPlanSheet } = await import("@/lib/documents/plan-sheet");
      const file = await buildPlanSheet(tenderId);
      if (!file) {
        setState("empty");
        return;
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      // Laisse au navigateur le temps d'ouvrir le fichier avant de libérer l'adresse.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setState("idle");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => void download()}
        disabled={working}
        className="flex w-full items-center gap-3 rounded-input border border-border bg-surface px-4 py-3 text-left text-sm font-semibold hover:border-primary/40 disabled:opacity-70"
      >
        <Layers aria-hidden="true" className="size-4 shrink-0 text-primary-strong" />
        <span className="flex-1">{working ? t.working : t.label}</span>
        {working ? (
          <LoaderCircle
            aria-hidden="true"
            className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
          />
        ) : (
          <Download aria-hidden="true" className="size-4 shrink-0" />
        )}
      </button>
      {(state === "error" || state === "empty") && (
        <p role="alert" className="text-sm text-danger">
          {t[state]}
        </p>
      )}
    </div>
  );
}
