"use client";

import { formatSiret } from "@menao/core";
import { useActionState, type ReactNode } from "react";
import { Alert, Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { verifySiret, type SireneCheckState } from "@/lib/artisan/actions";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.onboarding.company;

/** SIRET enregistré et sa vérification auprès de l'INSEE, à relancer au besoin. */
export function SiretCheck({
  siret,
  verified,
  initial = {},
  change,
}: {
  siret: string | null;
  verified: boolean;
  /** Réponse de l'INSEE à l'entreprise qui vient d'être choisie. */
  initial?: SireneCheckState;
  /** « Changer d'entreprise », tant que le dossier est en brouillon ; sinon, SIRET verrouillé. */
  change?: ReactNode;
}) {
  const [state, check, checking] = useActionState<SireneCheckState>(async () => {
    const result = await reachServer(verifySiret());
    return "lost" in result ? { status: "unavailable" } : result;
  }, initial);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <p className="flex flex-col">
          <span className="text-sm text-muted-foreground">{t.siretLabel}</span>
          <span className="font-semibold tabular-nums">{siret ? formatSiret(siret) : "—"}</span>
        </p>
        {change}
      </div>
      {!change && <p className="text-sm text-muted-foreground">{t.siretLocked}</p>}
      {!verified && !state.status && <p className="text-muted-foreground">{t.notVerified}</p>}
      {/* « Entreprise fermée » s'affiche avec la fiche. */}
      {state.status && state.status !== "inactive" && (
        <Alert tone={state.status === "ok" ? "success" : "error"}>{t.status[state.status]}</Alert>
      )}
      <form action={check} data-signup-demo="fill">
        {verified ? (
          <button
            type="submit"
            disabled={checking}
            className={`rounded-sm text-sm font-semibold text-primary-strong underline-offset-2 hover:underline disabled:opacity-60 ${focusRing}`}
          >
            {t.reverify}
          </button>
        ) : (
          <Button type="submit" disabled={checking || !siret}>
            {t.verify}
          </Button>
        )}
      </form>
    </div>
  );
}
