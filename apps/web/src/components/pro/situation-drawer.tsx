"use client";

import {
  SITUATION_MAX_PERCENT,
  netToPayCents,
  parisToday,
  retentionWorkTtcCents,
  situationAmounts,
  situationRetentionCents,
  situationGroups,
  type SituationAmendment,
  type SituationLine,
  type VatPart,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers, Lock } from "lucide-react";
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
 * avancement cumulé par partie du devis signé, puis par avenant signé (lot 112 F2 : moins-values
 * déduites en entier), aperçu des montants (@menao/core) ; la base refait le calcul, numérote et
 * produit le PDF.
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
  /** Retenue de garantie du devis (F-308) ; absente des anciens appels : aucune. */
  retention?:
    | { mode: "retenue"; percent: number; previousCents: number; creditsCents: number }
    | { mode: "caution" }
    | null;
  lines: SituationLine[];
  quoteVat: VatPart[];
  quoteTotalTtcCents: number;
  depositsTtcCents: number;
  previousProgress: Record<string, number>;
  previousVat: VatPart[];
  /** Avenants signés (lot 112 F2) : une partie chacun, clé `avenant:<id>`. */
  amendments: (SituationAmendment & { number: number | null })[];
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
  // Parties : celles du devis, puis une par avenant signé ayant des plus-values (lot 112 F2).
  const keys = [
    ...groups.map((g) => g.key),
    ...setup.amendments.filter((a) => a.plusLines.length > 0).map((a) => a.key),
  ];
  const [progress, setProgress] = useState<Record<string, number>>(() =>
    Object.fromEntries(keys.map((key) => [key, setup.previousProgress[key] ?? 0])),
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
    amendments: setup.amendments,
  });
  const raised = keys.some((key) => (progress[key] ?? 0) > (setup.previousProgress[key] ?? 0));
  // Retenue de garantie (lot 114) : même calcul que la base à l'émission (F-308).
  const retention =
    setup.retention?.mode === "retenue"
      ? situationRetentionCents({
          percent: setup.retention.percent,
          workTtcCents: retentionWorkTtcCents({
            lines: setup.lines,
            quoteVat: setup.quoteVat,
            quoteTotalTtcCents: setup.quoteTotalTtcCents,
            progress,
            amendments: setup.amendments,
          }),
          creditsCents: setup.retention.creditsCents,
          previousCents: setup.retention.previousCents,
          invoiceTtcCents: amounts.totalTtcCents,
        }).cents
      : 0;
  const amendmentDeposits = setup.amendments.reduce((sum, a) => sum + a.depositsTtcCents, 0);
  const amendmentsWork =
    amounts.amendments.reduce((sum, p) => sum + p.workHtCents, 0) - amounts.moinsHtCents;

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
        {groups.map((g) => (
          <ProgressPart
            key={g.key}
            title={g.title ?? t.noSection}
            htCents={g.htCents}
            before={setup.previousProgress[g.key] ?? 0}
            value={progress[g.key] ?? 0}
            onChange={(value) => setProgress((p) => ({ ...p, [g.key]: value }))}
          />
        ))}
      </ul>
      {setup.amendments.length > 0 && (
        <section aria-labelledby="situation-avenants" className="flex flex-col gap-3">
          <h3
            id="situation-avenants"
            className="text-[0.8125rem] font-bold tracking-[0.04em] text-muted-foreground uppercase"
          >
            {t.amendments}
          </h3>
          <ul className="flex flex-col gap-4">
            {setup.amendments.flatMap((a) => {
              const part = amounts.amendments.find((p) => p.key === a.key);
              const plusHt = part?.plusHtCents ?? 0;
              const moinsHt = part?.moinsHtCents ?? 0;
              return [
                ...(a.plusLines.length > 0
                  ? [
                      <ProgressPart
                        key={a.key}
                        title={a.label}
                        htCents={plusHt}
                        before={setup.previousProgress[a.key] ?? 0}
                        value={progress[a.key] ?? 0}
                        onChange={(value) => setProgress((p) => ({ ...p, [a.key]: value }))}
                      />,
                    ]
                  : []),
                ...(moinsHt > 0
                  ? [
                      <li
                        key={`${a.key}-moins`}
                        className="flex flex-col gap-2 rounded-card border border-border p-3.5"
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 truncate font-semibold">{a.label}</span>
                          <span className="shrink-0 text-sm font-semibold text-danger tabular-nums">
                            {euro(-moinsHt)} HT
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                          <Lock aria-hidden="true" className="size-3.5" />
                          {t.removed}
                        </span>
                      </li>,
                    ]
                  : []),
              ];
            })}
          </ul>
        </section>
      )}

      <dl className="flex flex-col gap-1.5 rounded-card bg-background p-3.5 text-[0.9375rem]">
        <dt className="text-sm text-muted-foreground">
          {t.work(euro(amounts.workHtCents), amounts.workPercent)}
        </dt>
        {setup.amendments.length > 0 && (
          <dt className="text-sm text-muted-foreground">
            {t.amendmentsWork(euro(amendmentsWork))}
          </dt>
        )}
        {setup.depositsTtcCents + amendmentDeposits > 0 && (
          <dt className="text-sm text-muted-foreground">
            {t.deposits(euro(setup.depositsTtcCents + amendmentDeposits))}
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
        {setup.retention?.mode === "retenue" && retention > 0 && (
          <>
            <div className="flex justify-between gap-3 text-warning">
              <dt>{t.retention(setup.retention.percent)}</dt>
              <dd className="tabular-nums">− {euro(retention)}</dd>
            </div>
            <div className="flex justify-between gap-3 font-bold">
              <dt>{t.netToPay}</dt>
              <dd className="tabular-nums">
                {euro(netToPayCents(amounts.totalTtcCents, retention))}
              </dd>
            </div>
          </>
        )}
      </dl>
      {setup.retention?.mode === "caution" && (
        <p className="text-[0.8125rem] text-muted-foreground">{t.retentionCaution}</p>
      )}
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

/** Une partie (du devis ou d'un avenant) : avancement cumulé en %, jamais en baisse. */
function ProgressPart({
  title,
  htCents,
  before,
  value,
  onChange,
}: {
  title: string;
  htCents: number;
  before: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const set = (next: number) =>
    onChange(Math.min(SITUATION_MAX_PERCENT, Math.max(before, Math.round(next) || 0)));
  return (
    <li className="flex flex-col gap-2 rounded-card border border-border p-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold">{title}</span>
        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
          {euro(htCents)} HT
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
      {before > 0 && <span className="text-xs text-muted-foreground">{t.already(before)}</span>}
    </li>
  );
}
