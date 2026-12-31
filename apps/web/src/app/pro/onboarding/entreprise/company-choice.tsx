"use client";

import { useState, useTransition } from "react";
import { AiWorking } from "@/components/ai-working";
import { CompanyFinder } from "@/components/pro/signup/company-step";
import { LinkButton } from "@/components/pro/signup/signup-ui";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { chooseCompany, type SireneCheckState } from "@/lib/artisan/actions";
import { reachServer } from "@/lib/reach-server";
import { SiretCheck } from "./siret-check";

const t = fr.pro.onboarding.company;

/**
 * Entreprise du dossier, tant qu'il est en brouillon (F-341, ADR 0524) : la recherche par nom de
 * l'inscription. Toucher une entreprise l'enregistre et la vérifie d'un seul geste.
 */
export function CompanyChoice({ siret, verified }: { siret: string | null; verified: boolean }) {
  const [changing, setChanging] = useState(false);
  const [result, setResult] = useState<SireneCheckState>({});
  const [pending, startTransition] = useTransition();

  function choose(next: string) {
    startTransition(async () => {
      const reply = await reachServer(chooseCompany(next));
      const answer: SireneCheckState = "lost" in reply ? { error: reply.error } : reply;
      // Entreprise trouvée : la fiche qui s'affiche le dit déjà.
      setResult(answer.status === "ok" ? {} : answer);
      // Refusée (déjà inscrite, dossier envoyé) : la recherche reste ouverte.
      if (!answer.error) setChanging(false);
    });
  }

  if (pending) return <AiWorking kind="calcul" label={t.checking} />;
  if (siret && !changing) {
    return (
      <SiretCheck
        key={siret}
        siret={siret}
        verified={verified}
        initial={result}
        change={
          <Button
            type="button"
            variant="outline"
            size="sm"
            block={false}
            onClick={() => {
              setResult({});
              setChanging(true);
            }}
          >
            {t.change}
          </Button>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {result.error && <Alert tone="error">{result.error}</Alert>}
      <CompanyFinder onPick={(company) => choose(company.siret)} onManual={choose} />
      {siret && <LinkButton onClick={() => setChanging(false)}>{t.keep}</LinkButton>}
    </div>
  );
}
