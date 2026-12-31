"use client";

import { quoteReminderState } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState, useTransition } from "react";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { remindQuote } from "@/lib/artisan/money-actions";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.quoteReminder;

/**
 * « Relancer » un devis envoyé, d'un toucher (F-454, ADR 0616) : le client reçoit l'e-mail de
 * relance, avec le mot de l'artisan. Au plus une fois tous les 3 jours, jamais le jour de l'envoi.
 * Rien ne s'affiche tant que la base ne sait pas quand ce devis a été relancé.
 */
export function QuoteRemindButton({
  quoteId,
  sentAt,
  remindedAt,
  now,
  primary = false,
  size = "sm",
  block = false,
}: {
  quoteId: string;
  sentAt: string | null;
  /** Dernière relance ; null : aucune ; undefined : inconnue ou devis qui n'attend plus rien. */
  remindedAt: string | null | undefined;
  now: Date;
  primary?: boolean;
  size?: "sm" | "md" | "lg";
  block?: boolean;
}) {
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (remindedAt === undefined) return null;
  const state = quoteReminderState({ sentAt, remindedAt }, now);
  if (state === "trop_tot") return null;
  if (sent || state === "deja_relance") {
    return (
      <span
        role={sent ? "status" : undefined}
        title={sent ? undefined : t.tooSoon}
        className={`inline-flex min-h-10 items-center justify-center gap-1.5 text-sm font-semibold text-success ${block ? "w-full" : ""}`}
      >
        <Check aria-hidden="true" className="size-4" />
        {t.done}
      </span>
    );
  }
  const send = () =>
    startTransition(async () => {
      setError(null);
      const result = await reachServer(remindQuote(quoteId));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSent(true);
      void queryClient.invalidateQueries({ queryKey: PRO_KEY });
    });
  return (
    <span className={`flex flex-col gap-1.5 ${block ? "w-full" : "items-end"}`}>
      <button
        type="button"
        disabled={pending}
        title={t.hint}
        onClick={send}
        className={buttonClasses({ variant: primary ? "primary" : "outline", size, block })}
      >
        {pending ? t.sending : t.action}
      </button>
      {error && (
        <span role="alert" className="max-w-56 text-right text-xs text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
