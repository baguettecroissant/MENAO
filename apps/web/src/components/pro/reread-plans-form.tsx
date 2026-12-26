"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ReadingScreen } from "@/components/pro/reading-screen";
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
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <>
      {pending && <ReadingScreen kind={kind} />}
      <Button
        type="button"
        variant="secondary"
        block={false}
        disabled={pending}
        onClick={() => {
          setPending(true);
          void (kind === "dpgf" ? readDpgfInBrowser : readPlansInBrowser)(tenderId).then((href) => {
            router.push(href as Route);
            router.refresh();
          });
        }}
      >
        {label}
      </Button>
    </>
  );
}
