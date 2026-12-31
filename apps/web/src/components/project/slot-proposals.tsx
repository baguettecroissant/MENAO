"use client";

import { useActionState } from "react";
import { DayLeaf } from "@/components/objects/objects";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { formatDayMonthShort, formatTime, keepHyphens } from "@/lib/format";
import { chooseSlot } from "@/lib/project/slot-actions";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.myChantiers.slots;

export type SlotProposal = {
  id: string;
  artisan: string;
  /** Projet concerné (sujet de la demande, sinon métier), ADR 0439. */
  project?: string | null;
  slots: string[];
  /** Mot de l'artisan avec ses créneaux (F-483). */
  message?: string | null;
};

/**
 * Créneaux proposés par les artisans (ADR 0222), en tête de l'espace client : un toucher fixe le
 * rendez-vous.
 */
export function SlotProposals({ proposals }: { proposals: readonly SlotProposal[] }) {
  if (proposals.length === 0) return null;
  return (
    <section
      aria-labelledby="creneaux-proposes"
      className="overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      <h2
        id="creneaux-proposes"
        className="px-4 pt-4 pb-1.5 font-display text-[1.1875rem] font-bold tracking-tight sm:px-5 sm:text-xl"
      >
        {t.title}
      </h2>
      <div className="divide-y divide-border">
        {proposals.map((p) => (
          <ProposalCard key={p.id} proposal={p} />
        ))}
      </div>
    </section>
  );
}

function ProposalCard({ proposal }: { proposal: SlotProposal }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-3 px-4 py-4 sm:items-start sm:gap-x-4 sm:px-5">
      <DayLeaf iso={null} className="w-11 sm:row-span-2 sm:w-14" />
      <div className="flex flex-col gap-0.5">
        {proposal.project && (
          <h3 className="font-sans text-[0.9375rem] leading-snug font-bold tracking-normal text-foreground">
            {keepHyphens(proposal.project)}
          </h3>
        )}
        <p className="text-[0.8125rem] leading-snug text-muted-foreground">
          {t.from(proposal.artisan)}
        </p>
      </div>
      <div className="col-span-2 flex flex-col gap-3 sm:col-span-1 sm:col-start-2">
        {proposal.message && (
          <p className="rounded-2xl rounded-tl-md bg-background px-3.5 py-2.5 text-[0.9375rem] leading-snug whitespace-pre-line text-foreground">
            {frenchSpacing(proposal.message)}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {proposal.slots.map((iso) => (
            <SlotButton key={iso} proposalId={proposal.id} slot={iso} />
          ))}
        </div>
        <p className="text-xs text-pretty text-muted-foreground">{t.hint}</p>
      </div>
    </div>
  );
}

function SlotButton({ proposalId, slot }: { proposalId: string; slot: string }) {
  const [state, action, pending] = useActionState(
    reachAction(chooseSlot.bind(null, proposalId, slot)),
    initialFormState,
  );
  return (
    <form action={action} className="flex flex-col gap-1">
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-11 items-center rounded-pill border border-primary/30 bg-primary-soft px-3 text-[0.8125rem] font-semibold sm:px-4 sm:text-sm text-primary-strong transition hover:border-primary hover:bg-primary hover:text-primary-foreground disabled:opacity-60"
      >
        {fr.pro.appointment.suggestion(formatDayMonthShort(slot), formatTime(slot))}
      </button>
      {state.error && <Alert tone="error">{state.error}</Alert>}
    </form>
  );
}
