"use client";

import { IMPORT_PILES, parisToday } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageLoading } from "@/components/page-loading";
import { QuoteToast, type QuoteNotice } from "@/components/pro/quote-ui";
import { Unreadable } from "@/components/pro/unreadable";
import { reprise } from "@/i18n/reprise";
import { carnetKey, fetchCarnet } from "@/lib/artisan/clients-data";
import { fetchImport, importKeyOf, importModel, type ImportState } from "@/lib/artisan/data-import";
import type { ImportContext } from "@/lib/artisan/data-import-runner";
import { type Refusal, takeImport, type TakeProgress } from "@/lib/artisan/data-import-take";
import { libraryQuery } from "@/lib/artisan/library-queries";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../app/space-context";
import { ClientsStep } from "./clients-step";
import { DepositStep } from "./deposit-step";
import { DoneStep, Taking } from "./done-step";
import { IMPORT_STEPS, type ImportFlow, ImportFlowContext, type ImportStep } from "./import-kit";
import { InvoicesStep } from "./invoices-step";
import { OriginStep } from "./origin-step";
import { PilesStep } from "./piles-step";
import { PricesStep } from "./prices-step";
import { QuotesStep } from "./quotes-step";
import { ReviewStep } from "./review-step";
import "./import.css";

const PATH = "/pro/reprise";

/** L'écran où reprendre : celui de l'adresse s'il a un sens, sinon là où l'artisan s'était arrêté. */
function stepFor(asked: string | null, { current, past, files }: ImportState): ImportStep {
  const step = IMPORT_STEPS.find((s) => s === asked);
  if (step === "origine") return step;
  if (step === "fini" && (current || past.length > 0)) return step;
  if (!current) return "origine";
  const read = files.some((f) => f.status === "lu");
  if (step && (step === "sortir" || read)) return step;
  if (step) return "sortir";
  if (files.length === 0) return "origine";
  return files.some((f) => f.status === "depose") || !read ? "sortir" : "verifier";
}

/** Reprise des données d'un autre logiciel (F-519, ADR 0676). */
export function ImportView() {
  const { artisanId } = useProSpace();
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const params = useSearchParams();
  const ctx = useMemo<ImportContext>(
    () => ({ supabase, queryClient, artisanId }),
    [supabase, queryClient, artisanId],
  );
  const imports = useQuery({
    queryKey: importKeyOf(artisanId),
    queryFn: () => fetchImport(supabase, artisanId),
    // Une réponse en cours d'enregistrement ne doit pas être remplacée par une lecture d'avant.
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });
  const carnet = useQuery({
    queryKey: carnetKey(artisanId),
    queryFn: () => fetchCarnet(supabase),
  });
  const library = useQuery(libraryQuery);

  const [notice, setNotice] = useState<QuoteNotice | null>(null);
  const [taking, setTaking] = useState<TakeProgress | "debut" | null>(null);
  const [refused, setRefused] = useState<Refusal[]>([]);
  const say = useCallback((text: string) => setNotice({ id: Date.now(), text }), []);
  const go = useCallback((step: ImportStep, quoteId?: string) => {
    const query = quoteId ? `?etape=${step}&devis=${quoteId}` : `?etape=${step}`;
    window.history.pushState(null, "", `${PATH}${query}`);
    window.scrollTo(0, 0);
  }, []);

  const state = imports.data;
  const model = useMemo(
    () =>
      state && carnet.data && library.data
        ? importModel(state, {
            carnet: carnet.data.clients,
            library: library.data.library,
            today: parisToday(),
            untitled: reprise.clients.untitled,
          })
        : null,
    [state, carnet.data, library.data],
  );
  // Quitter pendant le rangement : rien n'est perdu, mais autant prévenir.
  useEffect(() => {
    if (!taking) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [taking]);

  if (!state || !model) {
    const failed = [imports, carnet, library].find((q) => q.isError && !q.data);
    return failed ? <Unreadable onRetry={() => void failed.refetch()} /> : <PageLoading />;
  }

  async function take() {
    if (!state || !model) return;
    setTaking("debut");
    window.scrollTo(0, 0);
    try {
      const result = await takeImport(ctx, state, model, setTaking);
      setRefused(result.refused);
      go("fini");
    } catch {
      await queryClient.invalidateQueries({ queryKey: importKeyOf(artisanId) });
      say(reprise.taking.stopped);
    }
    setTaking(null);
  }

  const flow: ImportFlow = { ctx, state, model, go, say, take: () => void take(), refused };
  const step = stepFor(params.get("etape"), state);
  const quoteId = params.get("devis");
  return (
    <ImportFlowContext value={flow}>
      <main className="rp flex-1">
        {taking ? (
          <Taking
            piles={IMPORT_PILES.filter((k) => model.piles[k].count > 0)}
            now={taking === "debut" ? null : taking}
          />
        ) : step === "origine" ? (
          <OriginStep />
        ) : step === "sortir" ? (
          <DepositStep />
        ) : step === "verifier" ? (
          <PilesStep />
        ) : step === "clients" ? (
          <ClientsStep />
        ) : step === "prix" ? (
          <PricesStep />
        ) : step === "devis" ? (
          <QuotesStep />
        ) : step === "relire" ? (
          <ReviewStep key={quoteId} id={quoteId} />
        ) : step === "factures" ? (
          <InvoicesStep />
        ) : (
          <DoneStep />
        )}
      </main>
      <QuoteToast notice={notice} onClose={() => setNotice(null)} />
    </ImportFlowContext>
  );
}
