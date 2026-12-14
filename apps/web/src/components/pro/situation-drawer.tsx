"use client";

import {
  SITUATION_MAX_PERCENT,
  parisToday,
  situationAmounts,
  situationGroups,
  type SituationLine,
  type VatPart,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button, Field, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { issueSituation } from "@/lib/artisan/money-actions";
import { fetchSituationSetup, situationSetupKey } from "@/lib/artisan/situation-data";
import { createClient } from "@/lib/supabase/client";

const t = fr.pro.situation;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const euro = (cents: number) => euros.format(cents / 100);
const rate = (bp: number) => `${(bp / 100).toLocaleString("fr-FR")} %`;

/** AAAA-MM-JJ décalé de `days` jours (échéance par défaut : 30 jours). */
function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * « Facture de situation » (lot 111 C2b, ADR 0483), sur la fiche d'un chantier en cours :
 * avancement cumulé par partie du devis signé, aperçu des montants (@menao/core) ; la base
 * refait le calcul, numérote et produit le PDF.
 */
export function SituationButton({ chantierId }: { chantierId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" block={false} onClick={() => setOpen(true)}>
        <Layers aria-hidden="true" className="size-4" />
        {t.open}
      </Button>
      {open && <SituationDrawer chantierId={chantierId} onClose={() => setOpen(false)} />}
    </>
  );
}

function SituationDrawer({ chantierId, onClose }: { chantierId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const { data: setup, isError } = useQuery({
    queryKey: situationSetupKey(chantierId),
    queryFn: () => fetchSituationSetup(supabase, chantierId),
    staleTime: 0,
  });
  return (
    <Drawer
      open
      onClose={onClose}
      title={setup?.allowed ? t.title(setup.number) : t.open}
      backLabel={t.cancel}
    >
      {isError ? (
        <Alert tone="error">{t.loadError}</Alert>
      ) : !setup ? (
        <p className="text-sm text-muted-foreground">{t.loading}</p>
      ) : !setup.allowed ? (
        <Alert tone="info">{t.locked}</Alert>
      ) : (
        <SituationForm
          chantierId={chantierId}
          setup={setup}
          onDone={() => {
            void queryClient.invalidateQueries({ queryKey: PRO_KEY });
          }}
          onClose={onClose}
        />
      )}
    </Drawer>
  );
}

type Setup = {
  number: number;
  lines: SituationLine[];
  quoteVat: VatPart[];
  quoteTotalTtcCents: number;
  depositsTtcCents: number;
  previousProgress: Record<string, number>;
  previousVat: VatPart[];
};

export function SituationForm({
  chantierId,
  setup,
  onDone,
  onClose,
}: {
  chantierId: string;
  setup: Setup;
  onDone: () => void;
  onClose: () => void;
}) {
  const groups = situationGroups(setup.lines);
  const [id] = useState(() => crypto.randomUUID());
  const [progress, setProgress] = useState<Record<string, number>>(() =>
    Object.fromEntries(groups.map((g) => [g.key, setup.previousProgress[g.key] ?? 0])),
  );
  const [dueOn, setDueOn] = useState(() => addDays(parisToday(), 30));
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ numero: string; invoiceId: string | null } | null>(null);
  const [pending, startTransition] = useTransition();

  const amounts = situationAmounts({
    lines: setup.lines,
    quoteVat: setup.quoteVat,
    quoteTotalTtcCents: setup.quoteTotalTtcCents,
    depositsTtcCents: setup.depositsTtcCents,
    progress,
    previous: setup.previousVat,
  });
  const raised = groups.some((g) => (progress[g.key] ?? 0) > (setup.previousProgress[g.key] ?? 0));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (amounts.complete) return setError(t.complete);
    if (!raised || amounts.totalTtcCents <= 0) return setError(t.nothing);
    setError(null);
    startTransition(async () => {
      const result = await issueSituation({ id, chantierId, progress, dueOn });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDone({ numero: result.numero ?? "", invoiceId: result.invoiceId ?? null });
      onDone();
    });
  };

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success">{t.done(done.numero)}</Alert>
        {done.invoiceId && (
          <a
            href={`/factures/${done.invoiceId}/pdf`}
            target="_blank"
            rel="noopener"
            className="text-sm font-semibold text-primary-strong hover:underline"
          >
            {t.seePdf}
          </a>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          {fr.pro.settlement.close}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <Hint>{t.intro}</Hint>
      <ul className="flex flex-col gap-4">
        {groups.map((g) => {
          const before = setup.previousProgress[g.key] ?? 0;
          const value = progress[g.key] ?? before;
          const title = g.title ?? t.noSection;
          const set = (next: number) =>
            setProgress((p) => ({
              ...p,
              [g.key]: Math.min(SITUATION_MAX_PERCENT, Math.max(before, Math.round(next) || 0)),
            }));
          return (
            <li key={g.key} className="flex flex-col gap-2 rounded-card border border-border p-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-semibold">{title}</span>
                <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                  {euro(g.htCents)} HT
                </span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={SITUATION_MAX_PERCENT}
                  step={5}
                  value={value}
                  aria-label={t.progressOf(title)}
                  onChange={(e) => set(Number(e.target.value))}
                  className="min-w-0 flex-1 accent-foreground"
                />
                <label className="flex shrink-0 items-center gap-1 text-[0.9375rem] tabular-nums">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={before}
                    max={SITUATION_MAX_PERCENT}
                    value={value}
                    aria-label={t.progressOf(title)}
                    onChange={(e) => set(Number(e.target.value))}
                    className={`${inputClasses} !min-h-10 w-[4.5rem] !px-2 text-right tabular-nums`}
                  />
                  %
                </label>
              </div>
              {before > 0 && (
                <span className="text-xs text-muted-foreground">{t.already(before)}</span>
              )}
            </li>
          );
        })}
      </ul>

      <dl className="flex flex-col gap-1.5 rounded-card bg-background p-3.5 text-[0.9375rem]">
        <dt className="text-sm text-muted-foreground">
          {t.work(euro(amounts.workHtCents), amounts.workPercent)}
        </dt>
        {setup.depositsTtcCents > 0 && (
          <dt className="text-sm text-muted-foreground">
            {t.deposits(euro(setup.depositsTtcCents))}
          </dt>
        )}
        <div className="mt-1 flex justify-between gap-3">
          <dt>{t.totalHt}</dt>
          <dd className="tabular-nums">{euro(amounts.totalHtCents)}</dd>
        </div>
        {amounts.vat.map((v) => (
          <div key={v.rateBp} className="flex justify-between gap-3">
            <dt>{t.vat(rate(v.rateBp))}</dt>
            <dd className="tabular-nums">{euro(v.tvaCents)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 font-semibold">
          <dt>{t.totalTtc}</dt>
          <dd className="tabular-nums">{euro(amounts.totalTtcCents)}</dd>
        </div>
      </dl>
      {amounts.complete && <Alert tone="info">{t.complete}</Alert>}

      <Field
        label={t.dueOn}
        name="dueOn"
        type="date"
        value={dueOn}
        min={parisToday()}
        onChange={(e) => setDueOn(e.target.value)}
        required
      />
      <Hint>{t.notice}</Hint>
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" size="lg" disabled={pending || amounts.complete || !raised}>
        {pending ? t.saving : t.submit}
      </Button>
    </form>
  );
}
