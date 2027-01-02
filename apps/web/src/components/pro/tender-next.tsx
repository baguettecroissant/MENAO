"use client";

import { ArrowRight, ChevronRight, FileSignature, Trophy } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert, Button, buttonClasses, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { setTenderStatus } from "@/lib/artisan/tender-actions";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.tenders.next;

/**
 * Suite d'une offre chiffrée (F-415, ADR 0584) : rendue, puis obtenue ou non, puis passée en devis.
 * `chantierId` : chantier déjà créé pour ce projet, le devis y attend.
 */
export type TenderNext = { name: string; status: string; chantierId: string | null };

/** Marché obtenu : ce qu'il reste à faire se lit en tête de la fiche. */
export function TenderWon({
  chantierId,
  disabled,
  onQuote,
}: {
  chantierId: string | null;
  disabled: boolean;
  onQuote: () => void;
}) {
  return (
    <section
      aria-label={t.won}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[1.375rem] border border-success/25 bg-success-soft px-5 py-4"
    >
      <div className="flex items-center gap-3">
        <Trophy aria-hidden="true" className="size-6 shrink-0 text-success" />
        <p className="flex flex-col">
          <span className="text-lg leading-snug font-semibold">{t.won}</span>
          <span className="text-sm text-label">{chantierId ? t.started : t.wonHint}</span>
        </p>
      </div>
      {chantierId ? (
        <Link
          href={`/pro/chantiers/${chantierId}` as AnyRoute}
          className={buttonClasses({ block: false })}
        >
          {t.open}
        </Link>
      ) : (
        <Button type="button" block={false} disabled={disabled} onClick={onQuote}>
          {t.create}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Button>
      )}
    </section>
  );
}

/** Dans « Rendre le DPGF » : les postes chiffrés, dans un devis que le client signe en ligne. */
export function QuoteTile({
  chantierId,
  disabled,
  onQuote,
}: {
  chantierId: string | null;
  disabled: boolean;
  onQuote: () => void;
}) {
  const box = `flex items-start gap-3 rounded-input border border-border p-4 text-left hover:border-primary/40 disabled:pointer-events-none disabled:opacity-50 ${focusRing}`;
  const body = (
    <>
      <FileSignature aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-strong" />
      <span className="flex flex-1 flex-col gap-1">
        <span className="font-semibold">{t.tile}</span>
        <span className="text-sm text-muted-foreground">{chantierId ? t.started : t.tileHint}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
    </>
  );
  return chantierId ? (
    <Link href={`/pro/chantiers/${chantierId}` as AnyRoute} className={box}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onQuote} disabled={disabled} className={box}>
      {body}
    </button>
  );
}

/** Une question à la fois : l'offre est-elle partie, puis l'architecte a-t-il répondu. */
export function TenderFollowUp({
  tenderId,
  status,
  onWon,
}: {
  tenderId: string;
  status: string;
  onWon: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  if (status !== "en_cours" && status !== "envoye") return null;

  function say(next: "envoye" | "retenu" | "perdu") {
    setError(null);
    startSaving(async () => {
      const reply = await reachServer(setTenderStatus(tenderId, next));
      if (reply.error) setError(reply.error);
      else if (next === "retenu") onWon();
    });
  }

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="font-semibold">{status === "en_cours" ? t.sentAsk : t.answerAsk}</p>
        <div className="flex flex-wrap gap-2">
          {status === "en_cours" ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              block={false}
              disabled={saving}
              onClick={() => say("envoye")}
            >
              {t.sent}
            </Button>
          ) : (
            <>
              <Button
                type="button"
                size="sm"
                block={false}
                disabled={saving}
                onClick={() => say("retenu")}
              >
                {t.won}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                block={false}
                disabled={saving}
                onClick={() => say("perdu")}
              >
                {t.lost}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
