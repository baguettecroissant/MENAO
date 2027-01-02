"use client";

import { settingsHref } from "@/lib/artisan/settings-paths";
import {
  accountantPeriodRange,
  accountantPreviousSend,
  accountantRangeLabel,
  EXAMPLE_PLAN_TENDER_ID,
  nextAccountantSendLabel,
  nextAccountantSendPeriod,
  teamCan,
  teamIncluded,
  teamMemberName,
  teamSeatsLeft,
  type AccountantPeriod,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  Eye,
  History,
  Mail,
  MessagesSquare,
  PenLine,
  UserPlus,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AvailabilityScreen } from "@/components/agenda/availability-screen";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { AccountantSettingsForm } from "@/components/pro/accountant-settings";
import { AgentInvite } from "@/components/pro/agent/agent-invite";
import { useAgentAvailable } from "@/components/pro/agent/use-agent";
import { ArtisanAssistant } from "@/components/pro/artisan-assistant";
import { Fold, FoldGroup, FoldRow, FoldSection } from "@/components/pro/fold";
import { RequestsTabs } from "@/components/pro/requests-tabs";
import { PlanningCard } from "@/components/pro/score/menao-score-card";
import { SheetChip, sheetCard } from "@/components/pro/sheet";
import { TeamInviteForm, TeamMemberActions } from "@/components/pro/team-forms";
import { TenderList } from "@/components/pro/tender-list";
import { TenderNewForm } from "@/components/pro/tender-new-form";
import { ButtonLink, CardTitle } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { EXAMPLES_BASE } from "@/lib/artisan/examples-base";
import {
  accountantQuery,
  availabilityQuery,
  teamQuery,
  tendersQuery,
} from "@/lib/artisan/space-queries";
import { formatDay } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useProSpace } from "../space-context";

/**
 * Autres écrans de l'espace pro, affichés par le navigateur (navigation sans serveur, lot C,
 * ADR 0416) : lus d'avance quand leur lien est à l'écran, ils s'ouvrent sans attendre.
 */

/** Remplace l'adresse par celle d'un autre écran, comme la redirection de la page. */
function useReplace(to: string | null) {
  useEffect(() => {
    if (to) window.history.replaceState(null, "", to);
  }, [to]);
}

const longDay = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

const TEAM_TONES = {
  actif: "success",
  en_attente: "warning",
  suspendu_places: "warning",
  suspendu_patron: "neutral",
} as const;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part.slice(0, 1))
    .join("")
    .slice(0, 2)
    .toUpperCase();

/**
 * « Mon équipe » du patron (F-89, ADR 0240), depuis « Mon entreprise » (ADR 0447) : places de la formule (patron
 * compris), membres et leur état, invitation par e-mail. Formule Base : « Avec Premium et
 * Ultimate ».
 */
export function TeamScreen() {
  const t = fr.pro.team;
  const { data } = useQuery(teamQuery);
  useReplace(data?.kind === "none" ? "/pro/entreprise" : null);
  if (!data || data.kind === "none") return <PageLoading />;
  const { team, you } = data;
  // F-454 (ADR 0616) : les places en une phrase, les membres, puis l'invitation à ouvrir.
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="text-[0.9375rem] text-label sm:text-base">
            {teamIncluded(team) ? t.seats(team.used, team.seats) : t.lead}
          </p>
        </div>

        {!teamIncluded(team) ? (
          <section className={`${sheetCard} max-w-2xl`}>
            <h2 className="text-lg">{t.notIncluded.title}</h2>
            <p className="text-sm text-muted-foreground">{t.notIncluded.text}</p>
            <ButtonLink href={settingsHref("formule")} className="self-start">
              {t.notIncluded.cta}
            </ButtonLink>
          </section>
        ) : (
          <>
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
              <section aria-labelledby="team-members" className="flex min-w-0 flex-col gap-3">
                <h2 id="team-members" className="flex items-baseline gap-2 text-lg sm:text-xl">
                  {t.membersTitle}
                  <span className="font-sans text-sm font-semibold text-muted-foreground">
                    {team.members.length + 1}
                  </span>
                </h2>
                <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface shadow-card">
                  <li className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft font-display font-bold text-primary-strong">
                      {initials(you)}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="font-bold">{you}</span>
                      <span className="text-sm text-muted-foreground">{t.patron}</span>
                    </div>
                    <SheetChip tone="success" dot>
                      {t.states.actif}
                    </SheetChip>
                  </li>
                  {team.members.map((member) => {
                    const name = teamMemberName(member);
                    return (
                      <li key={member.userId} className="flex flex-col gap-3 px-4 py-3.5 sm:px-5">
                        <div className="flex items-center gap-3">
                          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft font-display font-bold text-primary-strong">
                            {initials(name)}
                          </span>
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-bold">{name}</span>
                            <span className="truncate text-sm text-muted-foreground">
                              {[
                                t.roles[member.role],
                                member.email && name !== member.email ? member.email : null,
                                member.since
                                  ? t.since(longDay.format(new Date(member.since)))
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>
                          <SheetChip tone={TEAM_TONES[member.state]} dot>
                            {t.states[member.state]}
                          </SheetChip>
                        </div>
                        <TeamMemberActions
                          userId={member.userId}
                          name={name}
                          role={member.role}
                          suspended={
                            member.state === "suspendu_places" || member.state === "suspendu_patron"
                          }
                          invited={member.state === "en_attente"}
                        />
                      </li>
                    );
                  })}
                </ul>
                <p className="text-[0.8125rem] text-muted-foreground">{t.workerNote}</p>
              </section>

              <FoldGroup label={t.invite.title}>
                {teamSeatsLeft(team) > 0 ? (
                  <InviteFold alone={team.members.length === 0} />
                ) : (
                  <p className="p-5 text-sm text-label">{t.full}</p>
                )}
              </FoldGroup>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

/** Inviter quelqu'un. Seul dans l'équipe : c'est la chose à faire, la ligne est déjà ouverte. */
function InviteFold({ alone }: { alone: boolean }) {
  const t = fr.pro.team.invite;
  // Retenu à l'arrivée : la première invitation envoyée ne referme pas la ligne sur sa confirmation.
  const [open] = useState(alone);
  return (
    <Fold icon={UserPlus} title={t.title} detail={t.short} open={open}>
      <p className="text-sm text-label">{t.hint}</p>
      <TeamInviteForm />
    </Fold>
  );
}

/**
 * « Aide et support » de l'espace artisan (F-86, ADR 0236) : l'assistante, qui connaît l'espace et
 * le compte de l'artisan, puis le contact de l'équipe. Aucune donnée à lire.
 */
export function HelpScreen() {
  const t = fr.pro.helpCenter;
  const { teamPosition } = useProSpace();
  // L'assistante personnelle (ADR 0590) remplace l'assistant de cette page dès qu'elle est en service.
  const agent = useAgentAvailable();
  // Refonte « Nette » (ADR 0253) : l'assistant à gauche, le contact à droite.
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="text-[0.9375rem] text-label sm:text-base">
            {agent ? fr.pro.agent.help.subtitle : t.subtitle}
          </p>
        </div>
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
          {agent ? <AgentInvite /> : <ArtisanAssistant />}
          <div className="flex flex-col gap-4">
            <FoldSection id="ecrire" title={t.contactTitle}>
              <a
                href={`mailto:${t.email}`}
                className="flex min-h-[3.875rem] items-center gap-3.5 px-4 py-3.5 hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:px-5"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background text-ink">
                  <Mail aria-hidden="true" className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">{t.email}</span>
                  <span className="text-sm text-muted-foreground">{t.contactText}</span>
                </span>
              </a>
              <FoldRow href="/contact" icon={PenLine} title={t.contactForm} />
              {/* Grand rangement (F-332, ADR 0515) : les échanges avec l'équipe, ici plutôt que
                  dans le menu du compte. */}
              <FoldRow href="/echanges" icon={MessagesSquare} title={fr.exchanges.title} />
              {/* Données d'exemple à tout moment (ADR 0190), rangées ici depuis le lot 104
                  (ADR 0447) : le patron seulement, comme avant dans « Mon profil ». */}
              {teamCan(teamPosition, "storefront") && (
                <FoldRow href="/pro/decouvrir" icon={Eye} title={fr.pro.hub.rows.examples} />
              )}
            </FoldSection>
          </div>
        </div>
      </div>
    </main>
  );
}

/**
 * Envoi au comptable (F-63) : réglages de l'envoi automatique, « Envoyer maintenant » et derniers
 * envois. L'adresse du comptable n'est lue que par l'artisan.
 */
export function AccountantScreen() {
  const t = fr.pro.accountant;
  const { today } = useProSpace();
  const { data } = useQuery(accountantQuery);
  if (!data) return <PageLoading />;
  const { settings, exports, missing } = data;
  const period: AccountantPeriod = settings?.period ?? "mensuel";
  const last = exports.find((row) => row.status === "envoye") ?? null;
  // Le tout dernier envoi a échoué : la ligne le dit et s'ouvre.
  const failed = exports[0] && exports[0].status !== "envoye" ? exports[0] : null;
  const nextLabel = settings?.enabled ? nextAccountantSendLabel(period, today) : null;
  // « Envoyer maintenant » : dernière période complète, peut-être déjà envoyée (F-267).
  const sendRange = accountantPeriodRange(period, today);
  const alreadySent = accountantPreviousSend(exports, sendRange);
  // F-454 (ADR 0616) : une adresse et un rythme ; ce qui manque et les envois passés, en lignes.
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href="/pro/factures"
          className="inline-flex items-center gap-1 self-start rounded-md text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {fr.pro.invoices.title}
        </Link>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">
            {nextLabel
              ? t.nextLine(nextLabel, nextAccountantSendPeriod(period, today).label)
              : t.subtitle}
          </p>
        </div>
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <AccountantSettingsForm
              initial={{
                enabled: settings?.enabled ?? false,
                email: settings?.email ?? "",
                period,
                includeInvoices: settings?.include_invoices ?? true,
                includeExpenses: settings?.include_expenses ?? true,
              }}
              saved={settings !== null}
              lastPeriod={sendRange.label}
              nextSend={nextLabel}
              alreadySent={
                alreadySent
                  ? { at: alreadySent.created_at, recipient: alreadySent.recipient }
                  : null
              }
            />
          </div>
          <FoldGroup>
            {missing > 0 && (
              <FoldRow
                href="/pro/depenses"
                visual={
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning">
                    <CircleAlert aria-hidden="true" className="size-5" />
                  </span>
                }
                title={t.missingTitle(missing)}
                detail={t.missingText(sendRange.label)}
              />
            )}
            <Fold
              id="derniers-envois"
              icon={History}
              title={t.historyTitle}
              open={failed !== null}
              detail={
                failed ? (
                  <span className="font-medium text-danger">
                    {t.failedOn(formatDay(failed.created_at))}
                  </span>
                ) : last ? (
                  [formatDay(last.created_at), t.counts(last.invoices_count, last.expenses_count)]
                    .filter(Boolean)
                    .join(" · ")
                ) : (
                  t.historyEmpty
                )
              }
            >
              {exports.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t.historyEmpty}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {exports.map((row) => (
                    <li key={row.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-[0.625rem] ${row.status === "envoye" ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}
                      >
                        {row.status === "envoye" ? (
                          <CircleCheck aria-hidden="true" className="size-[1.125rem]" />
                        ) : (
                          <CircleAlert aria-hidden="true" className="size-[1.125rem]" />
                        )}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="font-semibold">
                          {accountantRangeLabel(row.period_start, row.period_end)}
                        </span>
                        <span className="truncate text-[0.8125rem] text-muted-foreground">
                          {t.historyLine(formatDay(row.created_at), row.recipient)}
                        </span>
                        <span className="text-[0.8125rem] text-muted-foreground">
                          {[t.kinds[row.kind], t.counts(row.invoices_count, row.expenses_count)]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <SheetChip tone={row.status === "envoye" ? "success" : "danger"}>
                        {t.statuses[row.status]}
                      </SheetChip>
                    </li>
                  ))}
                </ul>
              )}
            </Fold>
          </FoldGroup>
        </div>
      </div>
    </main>
  );
}

/**
 * « Mes disponibilités » (F-44) : statut (pause, date de reprise), horaires de travail, congés
 * et absences, abonnement .ics pour Google Agenda, Apple Calendrier ou Outlook.
 */
export function AvailabilityPageScreen() {
  const { today } = useProSpace();
  const { data } = useQuery(availabilityQuery);
  if (!data) return <PageLoading />;
  return (
    <AvailabilityScreen
      availability={data.availability}
      paused={data.paused}
      availableFrom={data.availableFrom}
      today={today}
      visible={data.visible}
      hours={data.hours}
      absences={data.absences}
      feedUrl={data.feedUrl}
      feedLastReadAt={data.feedLastReadAt}
      planningCard={data.planning ? <PlanningCard updatedAt={data.planning.updatedAt} /> : null}
    />
  );
}

/** Dossier d'exemple tiré de plans (F-420, ADR 0588). */
const EXAMPLE_TENDER =
  `${EXAMPLES_BASE}/demandes/appels-offres/${EXAMPLE_PLAN_TENDER_ID}` as AnyRoute;

/**
 * Appels d'offres (F-136, ADR 0287) : onglet de Demandes pour le patron et le chef d'équipe.
 * Formule Ultimate : dépôt du DPGF et liste ; sinon, ce que la formule apporte.
 */
export function TendersScreen() {
  const t = fr.pro.tenders;
  const { artisanId, software } = useProSpace();
  const { data } = useQuery(tendersQuery);
  useReplace(data?.kind === "refused" ? "/pro/tableau-de-bord" : null);
  if (!data || data.kind === "refused") return <PageLoading />;
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">
            {software ? t.tabTenders : fr.pro.onboarding.requests.title}
          </h1>
          <p className="text-[0.9375rem] text-label sm:text-base">
            {software ? t.softwareSubtitle : t.subtitle}
          </p>
        </div>
        {!software && <RequestsTabs current="appels" />}

        {data.included ? (
          <TenderNewForm
            artisanId={artisanId}
            trades={data.trades}
            myTrades={data.myTrades}
            compact={data.tenders.length > 0}
          />
        ) : (
          <section className="@container overflow-hidden rounded-card border border-border bg-surface shadow-card">
            <div className="grid bg-background @3xl:grid-cols-[1fr_1.15fr]">
              <div className="flex flex-col justify-center gap-4 bg-surface p-5 sm:p-7">
                <CardTitle
                  title={software ? fr.pro.software.locked.badge : t.locked.title}
                  description={t.locked.body}
                />
                <ul className="flex flex-col gap-2 text-[0.9375rem]">
                  {t.locked.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <CircleCheck
                        aria-hidden="true"
                        className="mt-0.5 size-[1.125rem] shrink-0 text-success"
                      />
                      {point}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2.5">
                  <ButtonLink href={EXAMPLE_TENDER} block={false}>
                    {t.locked.example}
                  </ButtonLink>
                  <ButtonLink href={settingsHref("formule")} variant="outline" block={false}>
                    {software ? fr.pro.software.locked.cta : t.locked.cta}
                  </ButtonLink>
                </div>
              </div>
              <Image
                src="/images/exemples/appel-offres.webp"
                alt={t.locked.imageAlt}
                width={1640}
                height={928}
                className="h-auto w-full self-end"
              />
            </div>
          </section>
        )}

        {data.tenders.length > 0 ? (
          <TenderList tenders={data.tenders} />
        ) : (
          data.included && (
            <EmptyState
              illustration="demandes"
              action={
                <ButtonLink href={EXAMPLE_TENDER} variant="outline" block={false}>
                  {t.locked.example}
                </ButtonLink>
              }
            >
              {t.empty}
            </EmptyState>
          )
        )}
      </div>
    </main>
  );
}
