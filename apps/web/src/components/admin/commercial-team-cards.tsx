"use client";

import Link from "next/link";
import { useActionState, useTransition } from "react";
import { Alert, Button, Card, CardTitle, CheckboxField, Field } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import {
  createCommercialChallenge,
  deleteCommercialAnnouncement,
  endCommercialChallenge,
  publishCommercialAnnouncement,
} from "@/lib/admin/commercial-actions";
import { firstOfMonth } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.commercialTeam.admin;
const sources = fr.commercialTeam.hot.source;
const day = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});

export type HotAdmin = {
  rows: {
    id: string;
    source: string;
    company: string | null;
    city: string | null;
    offered_at: string;
    claimed_by: string | null;
    sector: boolean;
    done_at: string | null;
  }[];
  month_total: number;
  month_claimed_48h: number;
};

/** Back-office : contacts chauds et qui les a (ADR 0399), liens vers le pilotage et la carte. */
export function HotContactsAdminCard({ data }: { data: HotAdmin }) {
  const c = t.hotColumns;
  return (
    <Card className="flex flex-col gap-4 overflow-x-auto">
      <CardTitle
        title={t.hotTitle}
        description={t.hotLead(data.month_claimed_48h, data.month_total)}
        action={
          <span className="flex gap-3 text-sm font-semibold">
            <Link
              href={"/admin/commerciaux/pilotage" as AnyRoute}
              className="text-primary-strong hover:underline"
            >
              {t.pilotLink}
            </Link>
            <Link
              href={"/admin/commerciaux/carte" as AnyRoute}
              className="text-primary-strong hover:underline"
            >
              {t.mapLink}
            </Link>
          </span>
        }
      />
      {data.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.hotEmpty}</p>
      ) : (
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="text-xs font-bold tracking-[0.04em] text-muted-foreground uppercase">
            <tr className="border-b border-border">
              <th scope="col" className="py-2 pr-3">
                {c.company}
              </th>
              <th scope="col" className="py-2 pr-3">
                {c.source}
              </th>
              <th scope="col" className="py-2 pr-3">
                {c.city}
              </th>
              <th scope="col" className="py-2">
                {c.who}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="py-2.5 pr-3 font-semibold">
                  {r.company ?? "—"}
                </th>
                <td className="py-2.5 pr-3">{sources[r.source] ?? r.source}</td>
                <td className="py-2.5 pr-3 text-label">{r.city ?? "—"}</td>
                <td className="py-2.5 text-label">
                  {r.done_at
                    ? t.done
                    : r.claimed_by
                      ? t.taken(r.claimed_by)
                      : r.sector
                        ? `${t.offered} · ${firstOfMonth(day.format(new Date(r.offered_at)))}`
                        : t.free}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

export type AdminAnnouncement = {
  id: string;
  title: string;
  published_at: string;
  important: boolean;
};

/** Nouvelle annonce aux conseillers, et celles déjà publiées. */
export function AnnouncementAdminCard({ recent }: { recent: AdminAnnouncement[] }) {
  const [state, action, pending] = useActionState(publishCommercialAnnouncement, initialFormState);
  const [removing, startRemove] = useTransition();
  const f = t.announceFields;
  const v = (state.values ?? {}) as Partial<Record<string, string>>;
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle title={t.announceTitle} />
      <form action={action} className="flex flex-col gap-3" noValidate>
        <Field label={f.title} name="title" maxLength={120} defaultValue={v.title ?? ""} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="announcement-body" className="text-sm font-medium">
            {f.body}
          </label>
          <textarea
            id="announcement-body"
            name="body"
            rows={4}
            maxLength={1500}
            defaultValue={v.body ?? ""}
            className="rounded-input border border-border-strong bg-surface px-3 py-2 text-[0.9375rem]"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={f.linkUrl} name="linkUrl" maxLength={300} defaultValue={v.linkUrl ?? ""} />
          <Field
            label={f.linkLabel}
            name="linkLabel"
            maxLength={60}
            defaultValue={v.linkLabel ?? ""}
          />
        </div>
        <CheckboxField name="important">{f.important}</CheckboxField>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.success && <Alert tone="success">{state.success}</Alert>}
        <Button type="submit" block={false} disabled={pending} className="self-start">
          {t.publish}
        </Button>
      </form>
      {recent.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-border pt-3">
          <h3 className="text-sm font-bold">{t.recent}</h3>
          <ul className="flex flex-col">
            {recent.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                <span className="min-w-0 truncate">
                  {firstOfMonth(day.format(new Date(a.published_at)))} · {a.title}
                </span>
                <button
                  type="button"
                  disabled={removing}
                  onClick={() => startRemove(() => deleteCommercialAnnouncement(a.id))}
                  className="shrink-0 text-xs font-semibold text-danger hover:underline"
                >
                  {t.remove}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export type AdminChallenge = {
  id: string;
  title: string;
  done: number;
  target: number;
  ended: boolean;
} | null;

/** Défi d'équipe : en cours, ou un nouveau. Toujours collectif. */
export function ChallengeAdminCard({ current }: { current: AdminChallenge }) {
  const [state, action, pending] = useActionState(createCommercialChallenge, initialFormState);
  const [ending, startEnd] = useTransition();
  const f = t.challengeFields;
  const v = (state.values ?? {}) as Partial<Record<string, string>>;
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle title={t.challengeTitle} description={t.challengeHint} />
      {current && !current.ended && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-input bg-background px-3 py-2 text-sm">
          <span>{t.current(current.title, current.done, current.target)}</span>
          <button
            type="button"
            disabled={ending}
            onClick={() => startEnd(() => endCommercialChallenge(current.id))}
            className="text-xs font-semibold text-danger hover:underline"
          >
            {t.end}
          </button>
        </div>
      )}
      <form action={action} className="flex flex-col gap-3" noValidate>
        <Field label={f.title} name="title" maxLength={120} defaultValue={v.title ?? ""} />
        <Field
          label={f.target}
          name="target"
          type="number"
          min={1}
          max={10000}
          defaultValue={v.target ?? ""}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={f.startsOn} name="startsOn" type="date" defaultValue={v.startsOn ?? ""} />
          <Field label={f.endsOn} name="endsOn" type="date" defaultValue={v.endsOn ?? ""} />
        </div>
        <Field label={f.reward} name="reward" maxLength={200} defaultValue={v.reward ?? ""} />
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.success && <Alert tone="success">{state.success}</Alert>}
        <Button type="submit" block={false} disabled={pending} className="self-start">
          {t.launch}
        </Button>
      </form>
    </Card>
  );
}
