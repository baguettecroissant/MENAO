"use client";

import {
  FORMES_JURIDIQUES,
  apeLabel,
  directionsUrl,
  prospectTradeCodes,
  sireneDisplayName,
  skyMoment,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, MessageSquare, Navigation, Phone, UserPlus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ScreenProps } from "@/components/app/screens";
import { FindPhone } from "@/components/commercial/coach/find-phone";
import { RememberSeen } from "@/components/commercial/remember-seen";
import { ProspectCopilot } from "@/components/commercial/prospect-copilot";
import {
  CallLink,
  DoNotContactForm,
  FollowProspectForm,
  ProspectFollowForm,
  ReleaseProspectForm,
} from "@/components/commercial/prospect-forms";
import { facadeOf } from "@/components/commercial/street/facades";
import { ShopFront } from "@/components/commercial/street/street";
import { RealObject } from "@/components/objects/objects";
import { PageLoading } from "@/components/page-loading";
import { Alert, ButtonLink, Card, CardTitle, StatusBadge } from "@/components/ui";
import { useEmployee } from "@/components/commercial/employee";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import { formatDay, formatDayTime, parisInputValues } from "@/lib/format";

/**
 * Fiche d'un prospect, affichée par le navigateur (navigation sans serveur, ADR 0418) : depuis le
 * cache dès le clic (lue d'avance quand son lien est à l'écran), puis avec les données fraîches.
 */

const t = fr.commercialProspects;
const d = t.detail;
const c = fr.commercialCopilot;

/** Valeur du champ datetime-local (heure de Paris) pour un instant. */
function localInput(iso: string | null): string {
  if (!iso) return "";
  const { date, time } = parisInputValues(iso);
  return `${date}T${time}`;
}

const quickAction =
  "inline-flex min-h-11 items-center gap-2 rounded-button border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

function Back() {
  return (
    <Link
      href="/commercial/prospects"
      className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {d.back}
    </Link>
  );
}

/**
 * Fiche impossible à montrer : commercial sans fiche, suspendu, lecture en échec ou prospect
 * inconnu. Aussi rendue par la page du serveur pour une adresse qui n'est pas un identifiant.
 */
export function ProspectBlocked({
  reason,
}: {
  reason: "missing" | "suspended" | "error" | "absent";
}) {
  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <Back />
        {reason === "missing" ? (
          <Alert tone="info">{fr.commercialSpace.missing}</Alert>
        ) : reason === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : reason === "error" ? (
          <Alert tone="error">{t.errors.unavailable}</Alert>
        ) : (
          <Alert tone="info">{d.notFound}</Alert>
        )}
      </div>
    </main>
  );
}

/**
 * Fiche d'un prospect (F-65, lot 2, ADR 0206) : l'entreprise (registre public), le rappel du
 * premier contact, puis selon le cas « Suivre », mon suivi, ou « suivi par un collègue » ; toujours
 * « Ne plus contacter », définitif. Pour un prospect que je suis : le copilote (ADR 0223) et
 * l'historique de mes comptes rendus.
 */
export function ProspectScreen({ params }: ScreenProps) {
  const employee = useEmployee();
  const id = params.id ?? "";
  const { data: view } = useQuery(commercialQuery("prospect", id));
  if (!view) return <PageLoading />;
  if (view.kind === "blocked") return <ProspectBlocked reason={view.reason} />;
  const { p, brief, briefAt, reports, tradeLabels, link } = view;

  const place = [p.code_postal, p.commune].filter(Boolean).join(" ");
  const located = p.lat !== null && p.lon !== null;
  const facts: { label: string; value: ReactNode }[] = [
    { label: d.activity, value: apeLabel(p.ape_code) ?? p.ape_code },
    {
      label: d.legalForm,
      value: p.nature_juridique
        ? (FORMES_JURIDIQUES[p.nature_juridique] ?? p.nature_juridique)
        : null,
    },
    { label: d.created, value: p.date_creation ? formatDay(p.date_creation) : null },
    {
      label: d.staff,
      value: p.tranche_effectif ? (d.staffBands[p.tranche_effectif] ?? p.tranche_effectif) : null,
    },
    {
      label: d.address,
      value:
        p.adresse || place ? (
          <span className="flex flex-col items-start gap-1">
            <span>{p.adresse || place}</span>
            {located && (
              <a
                href={directionsUrl(p.lat, p.lon)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 font-medium text-primary-strong underline-offset-2 hover:underline"
              >
                <Navigation aria-hidden="true" className="size-4" />
                {d.directions}
              </a>
            )}
          </span>
        ) : null,
    },
    { label: d.siret, value: <span className="tabular-nums">{p.siret}</span> },
  ];

  return (
    <>
      <RememberSeen
        item={{
          kind: "prospect",
          id: p.id,
          nom: sireneDisplayName(p.nom) ?? p.nom,
          sub: [fr.commercialSearch.kinds.prospect, sireneDisplayName(p.commune)]
            .filter(Boolean)
            .join(" · "),
        }}
      />
      <main className="bg-background">
        <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
          <Back />
          {/* Son atelier : rideau baissé tant qu'il n'est pas sur MENAO (ADR 0538). */}
          <div className="grid grid-cols-1 overflow-clip rounded-card bg-surface shadow-card xl:grid-cols-2">
            <ShopFront
              name={sireneDisplayName(p.nom) ?? p.nom}
              facade={facadeOf(prospectTradeCodes(p.ape_code)[0])}
              lift={p.stage ? 1 : 0}
              moment={skyMoment(new Date(view.now))}
            />
            <div className="flex min-w-0 flex-col justify-center gap-2 p-4 sm:p-6 lg:p-8">
              <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem] break-words">
                {sireneDisplayName(p.nom)}
              </h1>
              {p.denomination && p.denomination !== p.nom && (
                <p className="text-sm text-muted-foreground">{sireneDisplayName(p.denomination)}</p>
              )}
              <div className="flex flex-wrap gap-2">
                {p.mine && (
                  <StatusBadge tone="primary">{t.status[p.status] ?? p.status}</StatusBadge>
                )}
                {p.stage && <StatusBadge tone="success">{t.stage[p.stage] ?? p.stage}</StatusBadge>}
                {p.rge && <StatusBadge tone="neutral">{d.rge}</StatusBadge>}
                {p.est_siege && <StatusBadge tone="neutral">{d.headOffice}</StatusBadge>}
              </div>
              {p.followed_by_other && (
                // Déjà vu par un collègue (ADR 0625) : dit en premier, avant toute action.
                <div
                  className={`mt-1 flex flex-col gap-0.5 rounded-[1.125rem] px-4 py-3 ${
                    p.status === "pas_interesse"
                      ? "bg-danger-soft text-danger"
                      : "bg-warning-soft text-warning"
                  }`}
                >
                  <b className="text-[0.9375rem]">
                    {p.suivi_par
                      ? (d.withOther[p.status]?.(p.suivi_par) ?? t.list.followedBy(p.suivi_par))
                      : t.list.followedByOther}
                  </b>
                  <span className="text-[0.8125rem] text-foreground">
                    {p.suivi_par ? d.withOtherHint(p.suivi_par) : d.followedByOther}
                  </span>
                </div>
              )}
              {view.myArtisanId && (
                // Inscrit avec ce conseiller (F-328) : sa fiche d'artisan, plus utile que le prospect.
                <Link
                  href={`/commercial/artisans/${view.myArtisanId}` as Route}
                  className="mt-2 flex items-center gap-3 rounded-[1.125rem] bg-success-soft px-4 py-3 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="text-[0.9375rem] text-success">
                      {fr.commercialArtisans.yours.title}
                    </b>
                    <span className="text-[0.8125rem] text-foreground">
                      {employee
                        ? fr.commercialArtisans.yours.textEmployee
                        : fr.commercialArtisans.yours.text}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-surface px-3.5 py-2 text-sm font-semibold text-foreground shadow-card">
                    {fr.commercialArtisans.yours.action}
                  </span>
                </Link>
              )}
              {/* Actions d'abord (ADR 0452) : l'inscrire avec son SIRET déjà rempli, l'appeler, lui écrire. */}
              {!p.followed_by_other && (!p.stage || p.phone) && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {!p.stage && (
                    <ButtonLink href={`/commercial/inscrire?prospect=${p.id}` as Route}>
                      <UserPlus aria-hidden="true" className="size-4" />
                      {d.signUp}
                    </ButtonLink>
                  )}
                  {p.phone && (
                    <>
                      <a href={`tel:${p.phone}`} className={quickAction}>
                        <Phone aria-hidden="true" className="size-4" />
                        {t.day.call}
                      </a>
                      <a href={`sms:${p.phone}`} className={quickAction}>
                        <MessageSquare aria-hidden="true" className="size-4" />
                        {d.sms}
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Refonte « Nette » (ADR 0260) : le copilote et l'historique à gauche ; l'entreprise et le suivi à droite. */}
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="flex min-w-0 flex-col gap-6">
              <p className="flex items-center gap-4 rounded-card bg-surface px-4 py-3 text-sm leading-relaxed text-label shadow-card sm:px-5">
                <RealObject name="combine" className="size-12" />
                <span className="flex-1">{d.firstContact}</span>
              </p>

              {p.mine && (
                <ProspectCopilot
                  prospectId={p.id}
                  phone={p.phone}
                  link={link}
                  brief={brief}
                  briefAt={briefAt}
                  tradeLabels={tradeLabels}
                />
              )}

              {reports.length > 0 && (
                <Card className="flex flex-col gap-3">
                  <CardTitle title={c.history.title} />
                  <ol className="flex flex-col">
                    {reports.map((r) => (
                      <li
                        key={r.id}
                        className="flex flex-col gap-1.5 border-t border-border py-3 text-sm first:border-t-0 first:pt-0"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-muted-foreground">
                            {formatDayTime(r.created_at)}
                          </span>
                          <StatusBadge
                            tone={
                              r.interest === "chaud"
                                ? "success"
                                : r.interest === "tiede"
                                  ? "warning"
                                  : "neutral"
                            }
                          >
                            {c.report.interests[r.interest] ?? r.interest}
                          </StatusBadge>
                        </div>
                        <p className="leading-relaxed break-words">{r.summary}</p>
                        {r.objections.length > 0 && (
                          <p className="text-muted-foreground">{r.objections.join(" · ")}</p>
                        )}
                        {r.next_action_label && (
                          <p className="text-muted-foreground">
                            {c.history.next(r.next_action_label)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                </Card>
              )}
            </div>
            <div className="flex flex-col gap-6 xl:sticky xl:top-6">
              <Card className="flex flex-col gap-3">
                <CardTitle title={d.company} />
                <dl className="flex flex-col">
                  {facts
                    .filter((f) => f.value)
                    .map((f) => (
                      <div
                        key={f.label}
                        className="flex flex-col gap-0.5 border-t border-border py-2.5 text-sm first:border-t-0 first:pt-0 sm:flex-row sm:gap-4"
                      >
                        <dt className="shrink-0 text-muted-foreground sm:w-36">{f.label}</dt>
                        <dd className="min-w-0 break-words">{f.value}</dd>
                      </div>
                    ))}
                </dl>
              </Card>

              {/* Numéro absent : cherché sur le site de l'entreprise (ADR 0398). */}
              {!p.phone && !p.followed_by_other && (
                <FindPhone prospectId={p.id} name={p.nom} commune={p.commune} />
              )}
              {p.mine ? (
                <Card className="flex flex-col gap-5">
                  <CardTitle
                    title={d.followTitle}
                    action={p.phone ? <CallLink phone={p.phone} label={t.day.call} /> : undefined}
                  />
                  <ProspectFollowForm
                    id={p.id}
                    status={p.status}
                    nextActionAt={localInput(p.next_action_at)}
                    phone={p.phone ?? ""}
                    notes={p.notes ?? ""}
                  />
                  <div className="border-t border-border pt-4">
                    <ReleaseProspectForm id={p.id} />
                  </div>
                </Card>
              ) : p.followed_by_other ? null : (
                <FollowProspectForm id={p.id} />
              )}

              <div className="px-1">
                <DoNotContactForm id={p.id} />
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
