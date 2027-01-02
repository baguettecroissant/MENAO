"use client";

import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { renewQuote } from "@/lib/artisan/quote-actions";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.quote.sent;

/**
 * Devis expiré (F-236, maquette du lot 95) : « Renvoyer avec une nouvelle date » ouvre l'envoi
 * de la nouvelle version, « Revoir le devis » ouvre l'éditeur. Les deux reprennent les mêmes lignes.
 */
export function ExpiredQuoteActions({
  quoteId,
  chantierId,
  disabled = false,
}: {
  quoteId: string;
  chantierId: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function renew(next: "envoi" | "editeur") {
    setError(null);
    startTransition(async () => {
      const result = await reachServer(renewQuote(quoteId));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: PRO_KEY });
      const base = `/pro/chantiers/${chantierId}/devis`;
      router.push((next === "envoi" ? `${base}/envoi` : base) as AnyRoute);
    });
  }

  return (
    <div className="flex flex-col gap-2 pt-1">
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="button" onClick={() => renew("envoi")} disabled={pending || disabled}>
        <RefreshCw aria-hidden="true" className="size-4" />
        {pending ? t.renewing : t.renew}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => renew("editeur")}
        disabled={pending || disabled}
      >
        {t.review}
      </Button>
    </div>
  );
}
