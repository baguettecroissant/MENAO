"use client";

import type { MoneyTransferNotice } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { ExampleLock } from "@/components/pro/examples";
import { Card, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { answerTransfer } from "@/lib/artisan/money-actions";
import { formatTimeAgo } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.moneyOverview;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Intitulé de la somme annoncée : « Acompte », « Situation n° 1 », « Acompte avenant n° 2 »… */
function itemLabel(item: MoneyTransferNotice): string {
  if (item.kind === "situation") return t.situationNumber(item.situationNumber ?? 1);
  if (item.kind === "acompte_avenant" && item.amendmentNumber) {
    return t.amendmentDeposit(item.amendmentNumber);
  }
  return t.kinds[item.kind] ?? item.kind;
}

/**
 * « Virements annoncés » dans Argent (F-298, lot 113, ADR 0491, maquette « Il confirme les
 * virements ») : le client dit avoir payé ; « Je l'ai reçu » note le règlement, « Pas encore »
 * le remet à encaisser (la relance reprend). Jamais compté comme payé sans l'artisan.
 */
export function MoneyTransfers({
  transfers,
  base = "/pro",
  example = false,
}: {
  transfers: readonly MoneyTransferNotice[];
  base?: string;
  example?: boolean;
}) {
  if (transfers.length === 0) return null;
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t.transfersTitle}</h2>
      <ul className="flex flex-col divide-y divide-border">
        {transfers.map((item) => (
          <TransferRow key={item.id} item={item} base={base} example={example} />
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{t.transfersNote}</p>
    </Card>
  );
}

function TransferRow({
  item,
  base,
  example,
}: {
  item: MoneyTransferNotice;
  base: string;
  example: boolean;
}) {
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const answer = (received: boolean) =>
    startTransition(async () => {
      setError(null);
      const result = await reachServer(answerTransfer(item.id, received));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDone(received ? t.transferDoneReceived : t.transferDoneNotYet);
      void queryClient.invalidateQueries({ queryKey: PRO_KEY });
    });
  const button = `inline-flex min-h-9 items-center gap-1.5 rounded-pill px-3.5 text-sm font-semibold disabled:opacity-60 ${focusRing}`;
  return (
    <li className="flex flex-col gap-2.5 py-3 first:pt-0">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <Link
            href={`${base}/chantiers/${item.chantierId}` as AnyRoute}
            className="truncate text-sm font-semibold hover:underline"
          >
            {t.transferItem(item.client || item.chantier, itemLabel(item))}
          </Link>
          {item.announcedAt && (
            <span className="text-[0.8125rem] text-muted-foreground">
              {t.transferAnnounced(formatTimeAgo(item.announcedAt))}
            </span>
          )}
        </span>
        <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
          {euros.format(item.amountCents / 100)}
        </span>
      </div>
      {done ? (
        <p role="status" className="text-xs text-success">
          {done}
        </p>
      ) : (
        <ExampleLock locked={example}>
          <span className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => answer(true)}
              className={`${button} bg-primary text-primary-foreground hover:opacity-90`}
            >
              <Check aria-hidden="true" className="size-4" />
              {t.transferReceived}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => answer(false)}
              className={`${button} border border-border-strong bg-surface text-foreground hover:bg-background`}
            >
              {t.transferNotYet}
            </button>
          </span>
        </ExampleLock>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
