"use client";

import { ReadingScreen } from "@/components/pro/reading-screen";
import { usePlanReading } from "@/components/pro/use-plan-reading";
import { Button } from "@/components/ui";
import { readDpgfInBrowser, readPlansInBrowser } from "@/lib/artisan/plan-reading-client";

/**
 * « Relire les plans » : l'IA relit les plans déposés, avec l'écran d'attente animé. La lecture
 * part du navigateur, puis la page du résultat s'ouvre (F-264). Même bouton pour un DPGF qui n'a
 * pas pu être lu (F-384).
 */
export function RereadPlansForm({
  tenderId,
  label,
  kind = "plan",
}: {
  tenderId: string;
  label: string;
  kind?: "plan" | "dpgf";
}) {
  const { reading, read, progress } = usePlanReading();
  return (
    <>
      {reading && <ReadingScreen kind={kind} {...progress} />}
      <Button
        type="button"
        variant="secondary"
        block={false}
        disabled={reading}
        onClick={() =>
          read((options) =>
            kind === "dpgf"
              ? readDpgfInBrowser(tenderId)
              : readPlansInBrowser(tenderId, undefined, options),
          )
        }
      >
        {label}
      </Button>
    </>
  );
}
