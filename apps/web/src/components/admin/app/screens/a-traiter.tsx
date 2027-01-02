"use client";

import {
  TASK_FAMILIES,
  countByFamily,
  documentIsValid,
  requiredDocumentTypes,
  type TaskFamily,
} from "@menao/core";
import type { CallLine } from "@menao/validation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, Clock, Phone, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { DecisionForm } from "@/app/admin/(app)/artisans/[id]/review-forms";
import { ProjectSelection } from "@/app/admin/(app)/tickets/project-selection";
import { CallSheet, type ActOnLine } from "@/components/admin/call-sheet";
import { useAdminDemo } from "@/components/admin/demo-mode";
import { Due, RowObject } from "@/components/admin/face";
import { TASKS_HREF } from "@/components/admin/sections";
import { useTeamAccess } from "@/components/admin/team-access";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { setTicketStatus } from "@/lib/admin/actions";
import { actOnCall } from "@/lib/admin/help-actions";
import { ADMIN_KEY, adminQuery } from "@/lib/admin/queries";
import { takeTask } from "@/lib/admin/task-actions";
import { FAMILY_OBJECT, taskKey, taskText, type TeamTask } from "@/lib/admin/task-text";
import { initialFormState } from "@/lib/auth/form";
import { formatDay, formatPhone } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";
import { TaskRow, TasksDone } from "./accueil";
import { lineKey, lineTarget } from "./artisans-appels";
import { TicketBody } from "./suivi-tickets";

const t = fr.admin.tasks;
const s = t.sheet;
/** Relue seule pendant que l'écran est ouvert : quelqu'un d'autre a pu traiter une ligne. */
const REFRESH_MS = 60_000;

type Filter = "tout" | "moi" | TaskFamily;

/**
 * « À traiter » (F-479, ADR 0640) : une seule file, le plus pressé en haut, un onglet par famille, et
 * la fiche à droite pour agir sans changer d'écran. Sur un écran étroit, la fiche prend la place de
 * la liste. L'onglet et la fiche ouverte sont dans l'adresse (`famille`, `t`).
 */
export function TasksScreen() {
  const { data, dataUpdatedAt } = useQuery({
    ...adminQuery("a-traiter"),
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  const params = useSearchParams();
  const wanted = params.get("t");
  useEffect(() => {
    if (wanted && window.matchMedia("(max-width: 1180px)").matches) window.scrollTo(0, 0);
  }, [wanted]);
  const head = (
    <div>
      <h1 className="ad-title">{fr.admin.sections.tasks}</h1>
      <p className="mt-1 text-muted-foreground">{fr.admin.sections.tasksIntro}</p>
    </div>
  );
  if (data === undefined) return <PageLoading inMain />;
  const { tasks } = data;
  if (!tasks) {
    return (
      <>
        {head}
        <Alert tone="error">{t.unavailable}</Alert>
      </>
    );
  }

  const now = new Date(dataUpdatedAt);
  const counts = countByFamily(tasks);
  const mine = tasks.filter((task) => task.mine).length;
  const asked = params.get("famille");
  const filter: Filter =
    asked === "moi" || TASK_FAMILIES.some((family) => family === asked)
      ? (asked as Filter)
      : "tout";
  const tabs: { key: Filter; label: string; count: number }[] = [
    { key: "tout", label: t.all, count: tasks.length },
    { key: "moi", label: t.mine, count: mine },
    ...TASK_FAMILIES.filter((family) => counts[family] > 0 || family === filter).map((family) => ({
      key: family,
      label: t.families[family],
      count: counts[family],
    })),
  ];
  const shown = tasks.filter(
    (task) => filter === "tout" || (filter === "moi" ? task.mine : task.family === filter),
  );
  const hrefOf = (next: { famille?: Filter; t?: string | null }) => {
    const search = new URLSearchParams();
    const family = next.famille ?? filter;
    if (family !== "tout") search.set("famille", family);
    if (next.t) search.set("t", next.t);
    const query = search.toString();
    return `${TASKS_HREF}${query ? `?${query}` : ""}`;
  };
  // Ligne choisie puis réglée : la fiche le dit, elle ne passe pas à une autre sous le doigt.
  const opened = wanted ? tasks.find((task) => taskKey(task) === wanted) : shown[0];
  const next = shown[0];

  return (
    <>
      {head}
      <nav aria-label={fr.admin.sections.tabsOf(fr.admin.sections.tasks)} className="ad-tabs">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={hrefOf({ famille: tab.key }) as AnyRoute}
            scroll={false}
            aria-current={tab.key === filter ? "page" : undefined}
            className="ad-tab"
          >
            {tab.label} <small>{tab.count}</small>
          </Link>
        ))}
      </nav>
      {shown.length === 0 && !wanted ? (
        <section className="ad-card">
          <TasksDone />
        </section>
      ) : (
        <div className="ad-file" data-open={wanted ? "" : undefined}>
          <section aria-label={t.list} className="ad-card ad-list">
            {shown.length === 0 ? (
              <TasksDone />
            ) : (
              <ul>
                {shown.map((task) => (
                  <li key={taskKey(task)}>
                    <TaskRow
                      task={task}
                      href={hrefOf({ t: taskKey(task) })}
                      now={now}
                      current={opened !== undefined && taskKey(task) === taskKey(opened)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <article className="ad-card ad-sheet">
            <Link href={hrefOf({}) as AnyRoute} scroll={false} className="ad-link ad-back">
              <ChevronLeft aria-hidden="true" className="size-4.5" />
              {t.back}
            </Link>
            {opened ? (
              <TaskSheet key={taskKey(opened)} task={opened} now={now} />
            ) : (
              <div className="ad-empty">
                <RowObject name="cafe" />
                <h2>{t.gone}</h2>
                {next && (
                  <Link
                    href={hrefOf({ t: taskKey(next) }) as AnyRoute}
                    data-main=""
                    className="ad-btn"
                  >
                    {t.next}
                  </Link>
                )}
              </div>
            )}
          </article>
        </div>
      )}
      <AllMessages />
    </>
  );
}

function TaskSheet({ task, now }: { task: TeamTask; now: Date }) {
  const { title, detail } = taskText(task);
  return (
    <>
      <header>
        <RowObject name={FAMILY_OBJECT[task.family]} />
        <div className="min-w-0 flex-1">
          {detail && <p className="text-muted-foreground">{detail}</p>}
          <h2>{title}</h2>
        </div>
      </header>
      <div className="ad-acts justify-between">
        <Due dueAt={task.dueAt} now={now} />
        {task.kind !== "notification" && <TakeButton task={task} />}
      </div>
      <TaskBody task={task} />
    </>
  );
}

/** « Je m'en occupe » : chacun voit qui a pris quoi. */
function TakeButton({ task }: { task: TeamTask }) {
  const [state, action, pending] = useActionState(takeTask, initialFormState);
  return (
    <form action={action} className="ad-acts ms-auto justify-end">
      <input type="hidden" name="kind" value={task.kind} />
      <input type="hidden" name="id" value={task.id} />
      <input type="hidden" name="take" value={task.mine ? "false" : "true"} />
      {state.error && <span className="text-sm text-danger">{state.error}</span>}
      {task.mine && (
        <span data-tone="ok" className="ad-tag">
          {t.forYou}
        </span>
      )}
      <button type="submit" disabled={pending} className={task.mine ? "ad-link" : "ad-btn"}>
        {task.mine ? t.release : task.owner ? t.takeOver(task.owner) : t.take}
      </button>
    </form>
  );
}

function TaskBody({ task }: { task: TeamTask }) {
  const { data } = task;
  switch (task.kind) {
    case "ticket":
      return data.type === "rappel_pro" ? <CallTask task={task} /> : <TicketTask id={task.id} />;
    case "aide":
      return <CallTask task={task} />;
    case "dossier":
    case "document":
    case "assurance":
      return data.artisan_id ? <DossierTask task={task} artisanId={data.artisan_id} /> : null;
    case "demande":
      return <RequestTask task={task} />;
    case "controle":
      return <Simple text={s.controle} href="/admin/conformite/controles" label={s.openChecks} />;
    case "abonnement":
      return (
        <Simple
          text={s.abonnement}
          href="/admin/abonnements?file=impayes"
          label={s.openSubscriptions}
        >
          <ArtisanLink id={data.artisan_id} />
        </Simple>
      );
    case "paiement":
      return (
        <Simple text={s.paiement} href="/admin/paiements?file=echoues" label={s.openPayments}>
          <ArtisanLink id={data.artisan_id} />
        </Simple>
      );
    case "commission":
      return (
        <Simple
          text={data.motif ?? t.titles.commission}
          href={`/admin/partenaires/${data.partenaire_id ?? ""}`}
          label={s.openPartner}
        />
      );
    case "candidat":
      return (
        <Simple
          text={typeof data.score === "number" ? s.candidat(data.score) : s.candidatNoTest}
          href={`/admin/candidats/${task.id}`}
          label={s.openCandidate}
        />
      );
    case "notification":
      return (
        <Simple
          text={s.notification}
          href="/admin/technique/notifications"
          label={s.openTechnical}
        />
      );
  }
}

/** Fiche courte : ce qu'il faut savoir, puis l'écran où le geste se fait. */
function Simple({
  text,
  href,
  label,
  children,
}: {
  text: string;
  href: string;
  label: string;
  children?: ReactNode;
}) {
  return (
    <>
      <p>{text}</p>
      <div className="ad-acts">
        <Link href={href as AnyRoute} data-main="" className="ad-btn">
          {label}
        </Link>
        {children}
      </div>
    </>
  );
}

function ArtisanLink({ id }: { id: string | null | undefined }) {
  const { sees } = useTeamAccess();
  if (!id || !sees("artisans")) return null;
  return (
    <Link href={`/admin/artisans/${id}` as AnyRoute} className="ad-btn">
      {s.openArtisan}
    </Link>
  );
}

const Loading = () => (
  <div aria-hidden="true" className="h-48 animate-pulse rounded-card bg-muted/50" />
);

/** Message, litige ou signalement : la même fiche que la page du ticket, à plat. */
function TicketTask({ id }: { id: string }) {
  const { sees } = useTeamAccess();
  if (!sees("clients")) return null;
  return <TicketTaskBody id={id} />;
}

function TicketTaskBody({ id }: { id: string }) {
  const { data } = useAdminView("tickets-fiche", id);
  if (data === undefined) return <Loading />;
  if (data === null) return <p className="text-muted-foreground">{t.gone}</p>;
  return (
    <>
      <div className="ad-flat">
        <TicketBody data={data} />
      </div>
      <div className="ad-acts border-t border-border pt-5">
        {/* Un litige se clôt par sa décision, pas d'un geste. */}
        {data.ticket.type !== "litige" && data.ticket.status !== "resolu" && (
          <form action={setTicketStatus}>
            <input type="hidden" name="ticketId" value={id} />
            <input type="hidden" name="status" value="resolu" />
            <button type="submit" data-main="" className="ad-btn">
              <Check aria-hidden="true" className="size-4.5" />
              {s.close}
            </button>
          </form>
        )}
        <Link href={`/admin/tickets/${id}` as AnyRoute} className="ad-btn">
          {s.openTicket}
        </Link>
      </div>
    </>
  );
}

/** Appel à passer : la fiche de « À appeler », avec ses gestes et ses notes. */
function CallTask({ task }: { task: TeamTask }) {
  const queryClient = useQueryClient();
  const demo = useAdminDemo();
  const { data, dataUpdatedAt } = useAdminView("appels");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (data === undefined) return <Loading />;
  const list = data.list;
  const line = list
    ? ([...list.requests, ...list.callbacks] as CallLine[]).find((x) => x.id === task.id)
    : undefined;
  if (!list || !line) {
    return (
      <Link href={"/admin/appels" as AnyRoute} data-main="" className="ad-btn self-start">
        {t.actions.appels}
      </Link>
    );
  }
  const act: ActOnLine = async (target, action, at) => {
    setPending(true);
    setError(null);
    // Données d'exemple : le serveur refuse par une redirection, qui affiche son message.
    const result = await actOnCall(action, lineTarget(target), at).then(
      ({ error: refused }) => ({ ok: !refused, error: refused ?? null }),
      () => ({ ok: false, error: demo ? null : fr.errors.generic }),
    );
    await queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
    setPending(false);
    setError(result.error);
    return result.ok;
  };
  return (
    <CallSheet
      key={lineKey(line)}
      line={line}
      list={list}
      now={new Date(dataUpdatedAt)}
      pending={pending}
      error={error}
      onAct={act}
    />
  );
}

const DOC_MARK = {
  valide: { icon: Check, tone: undefined },
  en_attente: { icon: Clock, tone: "blue" },
} as const;

/** Dossier : chaque document et son état ; la décision ici quand tout est validé. */
function DossierTask({ task, artisanId }: { task: TeamTask; artisanId: string }) {
  const { acts } = useTeamAccess();
  const { data: view } = useAdminView("artisans-fiche", artisanId);
  if (view === undefined) return <Loading />;
  if (view === null) return <p className="text-muted-foreground">{t.gone}</p>;
  const { artisan, documents, urlByPath } = view;
  const required = requiredDocumentTypes({ decennaleExempt: artisan.decennaleExempt });
  const rows = required.map((type) => {
    const all = documents
      .filter((d) => d.type === type)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    // Le document à vérifier passe devant celui qu'il remplace.
    const doc = all.find((d) => d.status === "en_attente") ?? all[0];
    const valid = all.some(
      (d) =>
        d.status === "valide" &&
        documentIsValid(type, {
          status: d.status,
          dateEmission: d.date_emission,
          dateFin: d.date_fin,
        }),
    );
    return { type, doc, valid };
  });
  const complete = rows.every((row) => row.valid);
  const pending = artisan.status === "en_verification";
  const file = `/admin/artisans/${artisanId}`;
  return (
    <>
      {task.kind === "assurance" && <p>{s.assurance}</p>}
      <div>
        {rows.map(({ type, doc }) => {
          const status = doc?.status ?? "manquant";
          const mark = DOC_MARK[status as keyof typeof DOC_MARK];
          const Icon = mark?.icon ?? X;
          const url = doc?.storage_path ? urlByPath[doc.storage_path] : null;
          return (
            <div key={type} className="ad-item">
              <span data-tone={mark ? mark.tone : "late"} className="ad-mark">
                <Icon aria-hidden="true" className="size-4.5" />
              </span>
              <div className="ad-text">
                <b>{t.documents[type] ?? t.documents.autre}</b>
                <small>
                  {[
                    s.docState[status] ?? status,
                    doc?.refusal_reason,
                    doc?.date_fin && t.until(formatDay(doc.date_fin)),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </small>
              </div>
              {url && (
                <a href={url} target="_blank" rel="noopener noreferrer" className="ad-link">
                  {s.open}
                </a>
              )}
            </div>
          );
        })}
      </div>
      {pending && complete && acts("dossiers") && (
        <DecisionForm artisanId={artisanId} canValidate />
      )}
      <div className="ad-acts">
        <Link
          href={file as AnyRoute}
          data-main={pending && complete ? undefined : ""}
          className="ad-btn"
        >
          {s.openFile}
        </Link>
      </div>
    </>
  );
}

/** Demande sans réponse : d'autres artisans à proposer au client, et son numéro. */
function RequestTask({ task }: { task: TeamTask }) {
  const { data } = useAdminView("a-traiter-demande", task.id);
  if (data === undefined) return <Loading />;
  if (data === null) return <p className="text-muted-foreground">{t.gone}</p>;
  const phone = data.client.phone;
  return (
    <>
      <p>
        {[
          data.waiting > 0 && s.noMatch(data.waiting),
          data.selection.length > 0 && s.propose(data.city ?? task.place ?? ""),
        ]
          .filter(Boolean)
          .join(" ")}
      </p>
      {data.description && (
        <p className="rounded-2xl bg-background px-4 py-3 whitespace-pre-line">
          {data.description}
        </p>
      )}
      <ProjectSelection projectId={task.id} artisans={data.selection} />
      <div className="ad-acts">
        {phone && (
          <a href={`tel:${phone}`} className="ad-btn">
            <Phone aria-hidden="true" className="size-4.5" />
            {s.callClient} · {formatPhone(phone)}
          </a>
        )}
        <Link href={`/admin/demandes/${task.id}` as AnyRoute} className="ad-btn">
          {s.openRequest}
        </Link>
      </div>
    </>
  );
}

/** L'historique des messages, pour qui suit les clients. */
function AllMessages() {
  const { sees } = useTeamAccess();
  if (!sees("clients")) return null;
  return (
    <Link href="/admin/tickets" className="ad-link self-start">
      {t.history}
    </Link>
  );
}
