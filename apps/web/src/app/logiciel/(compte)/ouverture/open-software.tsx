"use client";

import { ArrowRight } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert, Button, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { openSoftwareSpace, type SoftwareResult } from "@/lib/artisan/software-actions";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.software.opening;

/** Ouvre l'espace ; ce qui l'empêche est dit, avec de quoi le corriger. */
export function OpenSoftware() {
  const [state, setState] = useState<SoftwareResult>({});
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      {state.error && (
        <Alert tone="error">
          <span className="flex flex-col gap-2">
            <span>{state.error}</span>
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <TextLink href="/pro/onboarding/entreprise">{t.fixCompany}</TextLink>
              <TextLink href="/contact">{t.contact}</TextLink>
            </span>
          </span>
        </Alert>
      )}
      <Button
        size="lg"
        disabled={pending}
        className="rounded-full"
        onClick={() =>
          start(async () => {
            // Ouvert, l'action redirige : elle ne renvoie alors rien.
            const result = (await reachServer(openSoftwareSpace())) as SoftwareResult | undefined;
            if (result) setState(result);
          })
        }
      >
        {t.open}
        <ArrowRight aria-hidden="true" className="size-5" />
      </Button>
    </div>
  );
}
