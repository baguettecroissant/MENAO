import { settingsHref } from "@/lib/artisan/settings-paths";
import {
  type PlanUsage,
  type TrialSummary,
  nextPlan,
  requestLimitLevel,
  trialSummaryDaysLeft,
} from "@menao/core";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import { useAssistant } from "@/components/pro/assistant";
import { fr } from "@/i18n/fr";

const t = fr.pro.planLimits;

/**
 * Demandes du mois face à la limite de la formule (F-139, ADR 0290) : prévenir sans bloquer, à
 * 80 % de la limite, puis à la limite et au-delà. Site seulement (jamais dans l'application
 * native, CLAUDE.md règle 10) ; pour le patron, qui gère l'abonnement.
 */
export function PlanLimitBanner({ usage }: { usage: PlanUsage }) {
  const level = requestLimitLevel(usage.requests);
  const next = nextPlan(usage.plan);
  const limit = usage.requests.limit;
  if (level === "ok" || !next || limit === null) return null;
  const plan = t.plans[usage.plan ?? "base"] ?? "";
  const nextName = t.plans[next] ?? "";
  const text =
    level === "proche"
      ? t.proche(usage.requests.received, limit, plan, nextName)
      : level === "atteinte"
        ? t.atteinte(limit, plan, nextName)
        : t.depassee(usage.requests.received, limit, plan, nextName);
  return (
    <div
      role="status"
      className={`flex flex-col gap-2 rounded-card border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${
        level === "proche"
          ? "border-primary/25 bg-primary-softer text-primary-strong"
          : "border-warning/30 bg-warning-soft text-warning"
      }`}
    >
      <p>
        {text}
        {usage.requests.uncounted > 0 ? ` ${t.uncounted(usage.requests.uncounted)}` : null}
      </p>
      <Link
        href={settingsHref("formule")}
        className="shrink-0 font-semibold underline underline-offset-2"
      >
        {t.cta}
      </Link>
    </div>
  );
}

/**
 * Bilan de l'essai (F-233, ADR 0431, maquette du lot 93) : dans les 15 derniers jours, ce que la
 * formule a fait pour l'entreprise, avec ses propres chiffres. Site seulement, pour le patron.
 */
export function TrialSummaryBanner({ summary, now }: { summary: TrialSummary | null; now: Date }) {
  const { name } = useAssistant();
  const days = trialSummaryDaysLeft(summary, now);
  if (!summary || days === null) return null;
  const s = fr.pro.trialSummary;
  const facts = [
    summary.calls > 0 ? s.calls(name, summary.calls) : null,
    summary.quotes > 0 ? s.quotes(summary.quotes) : null,
    summary.reminders > 0 ? s.reminders(summary.reminders) : null,
  ].filter((fact): fact is string => fact !== null);
  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-card border border-success/30 bg-success-soft px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <Sparkles aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
        <p className="flex flex-col gap-0.5 text-sm">
          <span className="font-bold">{s.title(days)}</span>
          <span className="text-label">{facts.join(" ")}</span>
        </p>
      </div>
      <Link
        href={settingsHref("formule")}
        className="shrink-0 text-sm font-semibold underline underline-offset-2"
      >
        {s.cta(t.plans[summary.plan] ?? "")}
      </Link>
    </div>
  );
}
