"use client";

import { rgeConfirmation, type LeadProgress } from "@menao/core";
import { Check, X } from "lucide-react";
import Link from "next/link";
import { Tag } from "@/components/admin/fiche";
import { fr } from "@/i18n/fr";
import type { AdminViews } from "@/lib/admin/views";
import type { AnyRoute } from "@/lib/route";

/**
 * Morceaux communs aux onglets de la fiche d'un artisan (ADR 0285, 0643), affichée par le
 * navigateur (ADR 0419) : effet d'une action, parrainage, aide RGE, six derniers mois.
 */

const t = fr.admin.detail;
export const day = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
export const dateTime = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

/** Fiche d'un artisan telle que la lit le serveur (artisan trouvé). */
export type ArtisanView = NonNullable<AdminViews["artisans-fiche"]>;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Ce que fait une action sur l'accès de l'artisan, et ce qui ne change pas (ADR 0285). */
export function AccessEffect({ effect, keeps }: { effect: string; keeps: string }) {
  return (
    <dl className="fi-effect">
      <div>
        <span aria-hidden="true" className="ad-mark" data-tone="late">
          <X className="size-4" />
        </span>
        <dt>{t.effectLabel}</dt>
        <dd>{capital(effect)}</dd>
      </div>
      <div>
        <span aria-hidden="true" className="ad-mark">
          <Check className="size-4" />
        </span>
        <dt>{t.keepsLabel}</dt>
        <dd>{capital(keeps)}</dd>
      </div>
    </dl>
  );
}

const MONTH_FILL: Record<LeadProgress["status"], string | undefined> = {
  atteint: "ok",
  dans_les_temps: "blue",
  en_retard: "soon",
  manque: "late",
  hors_suivi: undefined,
};

/** Demandes des six derniers mois, avec l'objectif de chaque mois en pointillé. */
export function LeadMonths({ history }: { history: readonly LeadProgress[] }) {
  const l = fr.admin.leads;
  const max = Math.max(1, ...history.map((m) => Math.max(m.received, m.target ?? 0)));
  return (
    <ul aria-label={l.columns.history} className="flex items-end gap-2 sm:gap-3">
      {history.map((m) => (
        <li key={m.month} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <span className="sr-only">
            {l.historyBar(l.monthShort(m.month), m.received, m.target)}
          </span>
          <span aria-hidden="true" className="font-semibold tabular-nums">
            {m.received}
          </span>
          <span
            aria-hidden="true"
            className="relative flex h-24 w-full max-w-16 items-end rounded-lg bg-[#f6f3ea]"
          >
            <span
              data-fill={MONTH_FILL[m.status]}
              className="min-h-1 w-full rounded-lg bg-border-strong"
              style={{ height: `${(100 * m.received) / max}%` }}
            />
            {m.target !== null && (
              <span
                className="absolute inset-x-0 border-t-2 border-dashed border-foreground/35"
                style={{ bottom: `${(100 * m.target) / max}%` }}
              />
            )}
          </span>
          <span aria-hidden="true" className="text-sm text-muted-foreground">
            {l.monthShort(m.month)}
          </span>
        </li>
      ))}
    </ul>
  );
}

type ReferralLinked = NonNullable<NonNullable<ArtisanView["referral"]>["parrain"]>;

/** Parrain ou filleul : lien vers sa fiche, statut du parrainage et date d'inscription. */
export function ReferralPerson({ person }: { person: ReferralLinked }) {
  const tones = { en_attente: "blue", recompense: "ok", annule: null } as const;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Link
        href={`/admin/artisans/${person.id}` as AnyRoute}
        className="font-semibold text-primary-strong underline-offset-2 hover:underline"
      >
        {person.nom}
      </Link>
      <Tag tone={tones[person.status]}>{fr.admin.referrals.status[person.status]}</Tag>
      <span className="text-sm text-muted-foreground">
        {t.referral.since(day.format(new Date(person.created_at)))}
      </span>
    </span>
  );
}

/** Aide à la vérification d'une certification déclarée : l'annuaire RGE la confirme-t-il ? */
export function CertificationRgeHint({
  type,
  rows,
  today,
}: {
  type: string;
  rows: { organisme: string; certificate: string | null; endsOn: string }[];
  today: string;
}) {
  if (type === "autre") return null;
  const match = rgeConfirmation(type, rows, today);
  return match ? (
    <span className="block text-sm text-success">
      {t.certRgeConfirmed(match.certificate ?? match.organisme, day.format(new Date(match.endsOn)))}
    </span>
  ) : (
    <span className="block text-sm text-muted-foreground">{t.certRgeUnknown}</span>
  );
}
