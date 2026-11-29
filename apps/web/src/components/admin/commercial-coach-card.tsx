"use client";

import { useActionState } from "react";
import { Alert, Button, Card, CardTitle, Field } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { saveCommercialCoachSettings } from "@/lib/admin/commercial-actions";

const t = fr.commercialCoach.admin;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

export type CoachDashboard = {
  settings: { voice_minutes_day: number; phone_searches_day: number; monthly_budget_cents: number };
  tools: { tool: string; units: number; cost_millicents: number }[];
  commercials: number;
  tips_total: number;
  tips_useful: number;
};

/** Back-office : coût du coach IA des conseillers ce mois-ci et ses plafonds (ADR 0398). */
export function CommercialCoachCard({ data }: { data: CoachDashboard }) {
  const [state, action, pending] = useActionState(saveCommercialCoachSettings, initialFormState);
  const total = data.tools.reduce((sum, r) => sum + r.cost_millicents, 0) / 1000;
  const perAdvisor = data.commercials > 0 ? total / data.commercials : 0;
  const f = t.figures;
  const c = t.columns;
  return (
    <Card className="flex flex-col gap-4 overflow-x-auto">
      <CardTitle title={t.title} description={t.lead} />
      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-card border border-border bg-border sm:grid-cols-3">
        {[
          [f.cost, euros.format(total / 100), f.advisors(data.commercials)],
          [
            f.perAdvisor,
            euros.format(perAdvisor / 100),
            f.budget(roundEuros.format(data.settings.monthly_budget_cents / 100)),
          ],
          [f.tips, f.tipsValue(data.tips_useful, data.tips_total), f.tipsHint],
        ].map(([label, value, hint]) => (
          <div key={label} className="flex flex-col gap-1 bg-surface px-4 py-3">
            <dt className="text-sm font-semibold text-label">{label}</dt>
            <dd className="text-xl font-bold tabular-nums">{value}</dd>
            <dd className="text-[0.8125rem] text-muted-foreground">{hint}</dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-xs font-bold tracking-[0.04em] text-muted-foreground uppercase">
            <tr className="border-b border-border">
              <th scope="col" className="py-2 pr-3">
                {c.tool}
              </th>
              <th scope="col" className="py-2 pr-3">
                {c.units}
              </th>
              <th scope="col" className="py-2 pr-3">
                {c.unit}
              </th>
              <th scope="col" className="py-2 text-right">
                {c.cost}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.tools.map((r) => (
              <tr key={r.tool}>
                <th scope="row" className="py-3 pr-3 font-semibold">
                  {t.tools[r.tool] ?? r.tool}
                </th>
                <td className="py-3 pr-3 tabular-nums">
                  {r.tool === "voix" ? t.minutes(Math.round(r.units)) : Math.round(r.units)}
                </td>
                <td className="py-3 pr-3 text-label">{t.unitCost[r.tool]}</td>
                <td className="py-3 text-right font-semibold tabular-nums">
                  {euros.format(r.cost_millicents / 100_000)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={action} className="flex flex-col gap-3" noValidate>
          <h3 className="text-[1.0625rem] font-bold">{t.settings}</h3>
          <Field
            label={t.voice}
            name="voice"
            type="number"
            min={0}
            max={120}
            hint={t.perAdvisor}
            defaultValue={state.values?.voice ?? data.settings.voice_minutes_day}
          />
          <Field
            label={t.phone}
            name="phone"
            type="number"
            min={0}
            max={100}
            hint={t.perAdvisor}
            defaultValue={state.values?.phone ?? data.settings.phone_searches_day}
          />
          <Field
            label={t.budget}
            name="budget"
            inputMode="decimal"
            hint={t.budgetHint}
            defaultValue={state.values?.budget ?? data.settings.monthly_budget_cents / 100}
          />
          {state.error && <Alert tone="error">{state.error}</Alert>}
          {state.success && <Alert tone="success">{state.success}</Alert>}
          <Button type="submit" block={false} disabled={pending} className="self-start">
            {t.save}
          </Button>
        </form>
      </div>
      <p className="text-xs text-muted-foreground">{t.note}</p>
    </Card>
  );
}
