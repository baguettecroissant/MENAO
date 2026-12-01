"use client";

import { rgeConfirmation } from "@menao/core";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { sheetCard } from "@/components/pro/sheet";
import { StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AdminViews } from "@/lib/admin/views";

/**
 * Morceaux communs aux onglets de la fiche d'un artisan (ADR 0285), affichée par le navigateur
 * (ADR 0419) : sections, lignes d'information, parrainage, aide RGE.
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

/** Ce que fait une action sur l'accès de l'artisan, et ce qui ne change pas (ADR 0285). */
export function AccessEffect({ effect, keeps }: { effect: string; keeps: string }) {
  return (
    <dl className="flex flex-col gap-1 text-sm">
      <div>
        <dt className="inline font-semibold">{fr.admin.detail.effectLabel} </dt>
        <dd className="inline">{effect}</dd>
      </div>
      <div className="text-muted-foreground">
        <dt className="inline font-semibold text-label">{fr.admin.detail.keepsLabel} </dt>
        <dd className="inline">{keeps}</dd>
      </div>
    </dl>
  );
}

export function Section({
  id,
  title,
  children,
  tone = "card",
}: {
  id?: string;
  title: string;
  children: ReactNode;
  /** « highlight » : fond bleu clair (points à contrôler, ADR 0252). */
  tone?: "card" | "highlight";
}) {
  return (
    // Marge de défilement : la section ne passe pas sous l'en-tête fixe (ADR 0133).
    <section
      id={id}
      aria-label={title}
      className={`scroll-mt-64 ${
        tone === "highlight"
          ? "flex flex-col gap-3 rounded-card bg-primary-soft p-5 sm:p-6"
          : sheetCard
      }`}
    >
      <h2 className="text-lg">{title}</h2>
      {children}
    </section>
  );
}

type ReferralLinked = NonNullable<NonNullable<ArtisanView["referral"]>["parrain"]>;

/** Parrain ou filleul : lien vers sa fiche, statut du parrainage et date d'inscription. */
export function ReferralPerson({ person }: { person: ReferralLinked }) {
  const r = fr.admin.referrals;
  const tones = { en_attente: "primary", recompense: "success", annule: "neutral" } as const;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Link
        href={`/admin/artisans/${person.id}` as Route}
        className="font-medium text-primary underline-offset-2 hover:underline"
      >
        {person.nom}
      </Link>
      <StatusBadge tone={tones[person.status]}>{r.status[person.status]}</StatusBadge>
      <span className="text-xs text-muted-foreground">
        {t.referral.since(day.format(new Date(person.created_at)))}
      </span>
    </span>
  );
}

export function Info({
  label,
  value,
}: {
  label: string;
  value: string | null | false | undefined;
}) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="text-muted-foreground">{label} :</dt>
      <dd className="font-medium">{value || "—"}</dd>
    </div>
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
