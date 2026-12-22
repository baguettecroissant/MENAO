"use client";

import {
  cityName,
  clockLabel,
  helpDay,
  helpIsDue,
  helpPosition,
  helpStep,
  type GuideStepKey,
} from "@menao/core";
import type { CallLine, CallList } from "@menao/validation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing, Clock, Phone, Video, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { CallSheet, type ActOnLine } from "@/components/admin/call-sheet";
import { useAdminDemo } from "@/components/admin/demo-mode";
import { Drawer } from "@/components/drawer";
import { PageLoading } from "@/components/page-loading";
import { MoneyFigures } from "@/components/pro/money-figures";
import { Alert, Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { actOnCall, type CallTarget } from "@/lib/admin/help-actions";
import { ADMIN_KEY, adminQuery } from "@/lib/admin/queries";
import {
  currentSubscription,
  disablePush,
  enablePush,
  pushSupport,
} from "@/lib/commercial/push-client";
import { formatTimeAgo } from "@/lib/format";

/**
 * « À appeler » (F-338, ADR 0521, maquette du lot 126) : qui appeler, à quelle étape il bloque et
 * quoi lui dire. À gauche les demandes d'aide puis les inscriptions bloquées, à droite la fiche de
 * la ligne choisie (tiroir sur un écran étroit). La liste se relit toutes les 20 secondes.
 */
const t = fr.admin.calls;
const REFRESH_MS = 20_000;
const DAY_MS = 86_400_000;

/** Une ligne garde sa clé quand elle passe de « bloqué » à « pris en charge ». */
export const lineKey = (line: CallLine) =>
  line.kind === "rappel" ? `t:${line.id}` : `a:${line.artisanId}`;

export const lineTarget = (line: CallLine): CallTarget =>
  line.kind === "rappel"
    ? { ticket: line.id }
    : line.kind === "demande"
      ? { request: line.id }
      : { artisan: line.artisanId };

export const lineStep = (line: CallLine): GuideStepKey | null =>
  line.kind === "rappel" ? null : helpStep(line.facts, line.kind === "demande" ? line.step : null);

export const stalledDays = (since: string, now: Date) =>
  Math.max(1, Math.floor((now.getTime() - new Date(since).getTime()) / DAY_MS));

const inWhen = (iso: string, now: Date) => t.line.at(helpDay(iso, now), clockLabel(iso));

function status(line: CallLine, now: Date): { icon: LucideIcon; text: string; urgent: boolean } {
  if (line.kind === "bloque") {
    const reminders = line.reminders > 0 ? ` · ${t.line.reminders(line.reminders)}` : "";
    return {
      icon: Clock,
      text: `${t.line.since(stalledDays(line.since, now))}${reminders}`,
      urgent: false,
    };
  }
  const due = helpIsDue(line.dueAt, now);
  if (line.kind === "demande" && line.channel === "visio") {
    return { icon: Video, text: t.line.visio(inWhen(line.dueAt, now)), urgent: due };
  }
  const missed =
    line.kind === "demande" && line.attempts > 0 ? ` · ${t.line.attempts(line.attempts)}` : "";
  return {
    icon: Phone,
    text: `${due ? t.line.waiting(formatTimeAgo(line.dueAt, now)) : t.line.call(inWhen(line.dueAt, now))}${missed}`,
    urgent: due,
  };
}

function where(line: CallLine): string {
  if (line.kind === "rappel") return line.byPhone ? t.fromPhone : t.fromPro;
  const step = lineStep(line);
  const position = helpPosition(line.facts, step);
  return step && position ? t.step(position.index, t.steps[step]) : t.ready;
}

function subtitle(line: CallLine): string {
  const place = line.kind === "rappel" ? t.noAccount : line.city && cityName(line.city);
  return [line.trade, place].filter(Boolean).join(" · ");
}

function Row({
  line,
  now,
  selected,
  onSelect,
  onTake,
  pending,
}: {
  line: CallLine;
  now: Date;
  selected: boolean;
  onSelect: () => void;
  onTake: () => void;
  pending: boolean;
}) {
  const { icon: Icon, text, urgent } = status(line, now);
  const handled = line.kind !== "bloque" && line.handled;
  return (
    <li
      className={`relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-border/70 px-4 py-3 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1.2fr)_8.25rem] ${
        selected ? "bg-primary-softer shadow-[inset_3px_0_0_var(--color-primary)]" : ""
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected || undefined}
        className={`flex min-w-0 flex-col text-left leading-snug before:absolute before:inset-0 ${focusRing} rounded-sm`}
      >
        <span className="truncate text-[0.90625rem] font-bold">{line.name}</span>
        <span className="truncate text-[0.8125rem] text-label">{subtitle(line)}</span>
      </button>
      <span className="flex min-w-0 flex-col leading-snug max-sm:col-start-1 max-sm:row-start-2">
        <span className="text-[0.84375rem] font-bold">{where(line)}</span>
        <span
          className={`flex items-center gap-1.5 text-[0.8125rem] ${urgent ? "font-medium text-warning" : "text-label"}`}
        >
          <Icon aria-hidden="true" className="size-3.5 shrink-0" />
          {text}
        </span>
      </span>
      <span className="relative flex justify-end max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1">
        {handled ? (
          <span className="text-[0.84375rem] text-label">
            {line.mine ? t.mine : (line.handler ?? "")}
          </span>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={onTake}
            data-demo-block="save"
            className={`h-8 rounded-pill bg-primary px-3 text-[0.8125rem] font-semibold whitespace-nowrap text-primary-foreground hover:bg-primary-hover disabled:opacity-60 ${focusRing}`}
          >
            {t.take}
          </button>
        )}
      </span>
    </li>
  );
}

/** Alertes du navigateur : sur cet ordinateur ou ce téléphone, même la page fermée. */
function Alerts() {
  const [state, setState] = useState<"hidden" | "off" | "on">("hidden");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let active = true;
    void currentSubscription("/admin")
      .catch(() => null)
      .then((sub) => {
        if (!active || pushSupport() === "unsupported") return;
        setState(sub && Notification.permission === "granted" ? "on" : "off");
      });
    return () => {
      active = false;
    };
  }, []);
  if (state === "hidden") return null;
  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      {state === "on" ? (
        <span className="flex min-h-9 items-center gap-2 text-sm text-label">
          <BellRing aria-hidden="true" className="size-4 text-success" />
          {t.alerts.on}
          <button
            type="button"
            onClick={() => {
              void disablePush("/admin").then(() => setState("off"));
            }}
            className={`rounded-sm font-semibold text-primary-strong hover:underline ${focusRing}`}
          >
            {t.alerts.off}
          </button>
        </span>
      ) : (
        <Button
          size="sm"
          block={false}
          variant="secondary"
          disabled={pending}
          onClick={() => {
            setPending(true);
            setMessage(null);
            void enablePush("/admin").then((result) => {
              setPending(false);
              if (result === "ok") setState("on");
              else setMessage(result === "denied" ? t.alerts.denied : t.alerts.failed);
            });
          }}
        >
          <Bell aria-hidden="true" className="size-4" />
          {t.alerts.enable}
        </Button>
      )}
      {message && <p className="text-sm text-danger">{message}</p>}
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <h2 className="flex items-baseline gap-2 px-4 py-3.5">
        <span className="font-sans text-[0.9375rem] font-bold tracking-normal">{title}</span>
        <span className="font-sans text-sm font-normal tracking-normal text-label">{count}</span>
      </h2>
      {children}
    </section>
  );
}

function figures(list: CallList, asked: readonly CallLine[], now: Date) {
  const visios = list.requests.filter((r) => r.channel === "visio");
  return [
    {
      label: t.figures.calls,
      value: String(asked.length - visios.length),
      hint: t.figures.callsHint,
    },
    {
      label: t.figures.visios,
      value: String(visios.length),
      hint: visios[0]
        ? `${helpDay(visios[0].dueAt, now)} à ${clockLabel(visios[0].dueAt)}`
        : t.figures.visiosNone,
    },
    {
      label: t.figures.stalled,
      value: String(list.stalled.length),
      hint: t.figures.stalledHint,
    },
    { label: t.figures.solved, value: String(list.solvedToday), hint: t.figures.solvedHint },
  ];
}

export function CallsScreen() {
  const queryClient = useQueryClient();
  const { data, dataUpdatedAt } = useQuery({
    ...adminQuery("appels"),
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const demo = useAdminDemo();
  const [pending, setPending] = useState(false);

  if (data === undefined) return <PageLoading inMain />;
  const { list } = data;
  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {t.title}
        </h1>
        <p className="text-sm text-muted-foreground">{t.lead}</p>
      </div>
      <Alerts />
    </div>
  );
  if (!list) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Alert tone="error">{t.unavailable}</Alert>
      </div>
    );
  }

  const now = new Date(dataUpdatedAt);
  // Les plus pressés d'abord, demandes de l'inscription et des pages Pro ensemble.
  const asked = [...list.requests, ...list.callbacks].sort((a, b) =>
    a.dueAt.localeCompare(b.dueAt),
  );
  const lines: CallLine[] = [...asked, ...list.stalled];
  // Ligne choisie partie de la liste (réglée, pas de réponse) : la fiche se vide, elle ne passe pas
  // à un autre artisan sous le doigt.
  const current = (chosen ? lines.find((line) => lineKey(line) === chosen) : lines[0]) ?? null;

  const act: ActOnLine = async (line, action, at) => {
    setPending(true);
    setError(null);
    // Démonstration : le serveur refuse l'action par une redirection, qui affiche son message.
    // Réseau coupé : l'appel échoue aussi. Dans les deux cas, les boutons redeviennent actifs.
    const result = await actOnCall(action, lineTarget(line), at).then(
      ({ error }) => ({ ok: !error, error: error ?? null }),
      () => ({ ok: false, error: demo ? null : fr.errors.generic }),
    );
    await queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
    setPending(false);
    setError(result.error);
    return result.ok;
  };
  const select = (line: CallLine) => {
    setChosen(lineKey(line));
    setError(null);
  };
  const row = (line: CallLine) => (
    <Row
      key={lineKey(line)}
      line={line}
      now={now}
      selected={current !== null && lineKey(line) === lineKey(current)}
      pending={pending}
      onSelect={() => {
        select(line);
        setDrawer(true);
      }}
      onTake={() => {
        select(line);
        void act(line, "prendre");
      }}
    />
  );
  const sheet = current && (
    <CallSheet
      key={lineKey(current)}
      line={current}
      list={list}
      now={now}
      pending={pending}
      error={error}
      onAct={act}
    />
  );

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23.25rem]">
      <div className="flex min-w-0 flex-col gap-5">
        {header}
        <MoneyFigures label={t.figures.label} cells={figures(list, asked, now)} />
        {/* Fiche ouverte à côté : c'est elle qui dit l'erreur. */}
        {error && (
          <div className={current ? "xl:hidden" : undefined}>
            <Alert tone="error">{error}</Alert>
          </div>
        )}
        <Section title={t.asked} count={asked.length}>
          {asked.length ? (
            <ul>{asked.map(row)}</ul>
          ) : (
            <p className="border-t border-border/70 px-4 py-4 text-sm text-label">{t.askedEmpty}</p>
          )}
        </Section>
        <Section title={t.stalled} count={list.stalled.length}>
          {list.stalled.length ? (
            <ul>{list.stalled.map(row)}</ul>
          ) : (
            <p className="border-t border-border/70 px-4 py-4 text-sm text-label">
              {t.stalledEmpty}
            </p>
          )}
        </Section>
      </div>
      <aside
        aria-label={t.sheet.label}
        className="sticky top-20 max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-card border border-border bg-surface p-5 shadow-card max-xl:hidden"
      >
        {sheet ?? <p className="text-sm text-label">{t.sheet.choose}</p>}
      </aside>
      <NarrowSheet open={drawer && current !== null} onClose={() => setDrawer(false)}>
        {sheet}
      </NarrowSheet>
    </div>
  );
}

/** Écran étroit : la fiche s'ouvre en tiroir au toucher d'une ligne. */
function NarrowSheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 79.99rem)");
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  if (!narrow) return null;
  return (
    <Drawer open={open} onClose={onClose} title={t.sheet.label} backLabel={t.sheet.close} side>
      {open ? children : null}
    </Drawer>
  );
}
