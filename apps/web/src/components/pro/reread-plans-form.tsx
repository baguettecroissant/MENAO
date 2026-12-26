"use client";

import { ReadingScreen } from "@/components/pro/reading-screen";
import { usePlanReading } from "@/components/pro/use-plan-reading";
import { Button, focusRing } from "@/components/ui";
import { readDpgfInBrowser, readPlansInBrowser } from "@/lib/artisan/plan-reading-client";

/**
 * « Relire les plans » : l'IA relit les plans déposés, avec l'écran d'attente animé. La lecture
 * part du navigateur, puis la page du résultat s'ouvre (F-264). Même bouton pour un DPGF qui n'a
 * pas pu être lu (F-384) ; `link` : au fil d'un texte, pour un PDF mal découpé (F-393).
 */
export function RereadPlansForm({
  tenderId,
  label,
  kind = "plan",
  link = false,
}: {
  tenderId: string;
  label: string;
  kind?: "plan" | "dpgf";
  link?: boolean;
}) {
  const { reading, read, progress } = usePlanReading();
  const start = () =>
    read((options) =>
      kind === "dpgf"
        ? readDpgfInBrowser(tenderId)
        : readPlansInBrowser(tenderId, undefined, options),
    );
  return (
    <>
      {reading && <ReadingScreen kind={kind} {...progress} />}
      {link ? (
        <button
          type="button"
          disabled={reading}
          onClick={start}
          className={`rounded-sm font-semibold underline underline-offset-2 ${focusRing}`}
        >
          {label}
        </button>
      ) : (
        <Button type="button" variant="secondary" block={false} disabled={reading} onClick={start}>
          {label}
        </Button>
      )}
    </>
  );
}
