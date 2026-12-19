"use client";

import type { CommercialMoneyTodo, NextAction } from "@menao/core";
import {
  Award,
  CalendarCheck,
  ChevronRight,
  Hourglass,
  Link2,
  Phone,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { type ArtisanAlert, RelanceDialog } from "@/components/commercial/field/artisan-alerts";
import { fr } from "@/i18n/fr";

const t = fr.commercialField.home.todo;

/** Une action prête à afficher : textes et lien calculés par le serveur (ADR 0398). */
export type ShownAction = NextAction & {
  title: string;
  reason: string;
  chips: string[];
  href: string;
  cta: string;
};

export type HomeStart = { done: number; total: number; next: string | null };

const ICONS: Record<Exclude<NextAction["kind"], "tournee">, [LucideIcon, string]> = {
  fin_essai: [Hourglass, "bg-warning-soft text-warning"],
  bloque: [TriangleAlert, "bg-danger-soft text-danger"],
  relance: [Phone, "bg-warning-soft text-warning"],
  rdv: [CalendarCheck, "bg-primary-soft text-primary-strong"],
  lien: [Link2, "bg-primary-soft text-primary-strong"],
};

/** Lignes montrées avant « Voir n de plus ». */
const SHOWN = 6;
/** Genres regroupés en une ligne dépliable à partir de ce nombre (ADR 0510). */
const GROUPED: readonly NextAction["kind"][] = ["fin_essai", "bloque"];
const GROUP_FROM = 3;

type Line = { action: ShownAction } | { kind: NextAction["kind"]; items: ShownAction[] };

/** Les actions dans l'ordre, celles d'un même genre nombreux réunies à la place de la première. */
function lines(rows: readonly ShownAction[]): Line[] {
  const out: Line[] = [];
  for (const a of rows) {
    const same = rows.filter((r) => r.kind === a.kind);
    if (GROUPED.includes(a.kind) && same.length >= GROUP_FROM) {
      if (same[0] === a) out.push({ kind: a.kind, items: same });
      continue;
    }
    out.push({ action: a });
  }
  return out;
}

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €`;

const pill =
  "inline-flex min-h-10 shrink-0 items-center rounded-full bg-primary-soft px-3.5 text-sm font-bold text-primary-strong focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/**
 * « À faire » de l'accueil du conseiller (lot 106, ADR 0453) : une seule liste, dans l'ordre.
 * D'abord l'argent qui attend (RIB, facturation, facture), puis les artisans à relancer ou à
 * appeler et les rendez-vous, chacun avec son geste, et « Bien démarrer » tant que le badge
 * n'est pas obtenu. « Plus tard » sur l'argent vaut pour la journée, sur ce téléphone.
 */
export function HomeTodo({
  money,
  actions,
  alerts,
  advisor,
  start,
  today,
}: {
  money: CommercialMoneyTodo | null;
  actions: ShownAction[];
  alerts: ArtisanAlert[];
  advisor: string;
  start: HomeStart | null;
  today: string;
}) {
  const laterKey = "menao-argent-plus-tard";
  const [moneyLater, setMoneyLater] = useState(false);
  const [open, setOpen] = useState<ArtisanAlert | null>(null);
  const [all, setAll] = useState(false);
  const [opened, setOpened] = useState<readonly string[]>([]);
  // Lu après l'hydratation : le serveur ne connaît pas ce choix, gardé sur ce téléphone.
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMoneyLater(window.localStorage.getItem(laterKey) === today);
    } catch {
      // stockage indisponible : la carte reste affichée
    }
  }, [today]);

  const rows = actions.filter((a) => a.kind !== "tournee");
  const grouped = lines(rows);
  const shown = all ? grouped : grouped.slice(0, SHOWN);
  const showMoney = money !== null && !moneyLater;
  const total = (showMoney ? 1 : 0) + grouped.length + (start ? 1 : 0);
  const alertOf = (key: string) => alerts.find((a) => a.subject === key) ?? null;

  function action(a: ShownAction): ReactNode {
    const alert = alertOf(a.key);
    if ((a.kind === "bloque" || (a.kind === "fin_essai" && !a.phone)) && alert) {
      return (
        <button type="button" onClick={() => setOpen(alert)} className={pill}>
          {a.kind === "bloque" ? t.relaunch : t.message}
        </button>
      );
    }
    if (a.phone && (a.kind === "fin_essai" || a.kind === "relance")) {
      return (
        <a href={`tel:${a.phone}`} className={pill}>
          {t.call}
        </a>
      );
    }
    return (
      <Link href={a.href as Route} className={pill}>
        {a.kind === "lien" ? t.resend : t.open}
      </Link>
    );
  }

  function row(a: ShownAction, nested = false): ReactNode {
    const [Icon, tone] = ICONS[a.kind as keyof typeof ICONS];
    // Fin d'essai ou dossier bloqué : l'alerte porte l'artisan (« fin_essai:<id> »), son nom
    // ouvre sa fiche (F-328).
    const artisanId =
      a.kind === "fin_essai" || a.kind === "bloque" ? (a.key.split(":")[1] ?? null) : null;
    const text = (
      <>
        <b className="text-[0.9375rem]">{a.title}</b>
        <span className="text-[0.8125rem] leading-snug text-muted-foreground">{a.reason}</span>
      </>
    );
    return (
      <li
        key={a.key}
        className={`flex items-center gap-3 border-t border-border py-3.5 pr-3.5 first:border-t-0 ${
          nested ? "bg-background/60 pl-8" : "pl-4"
        }`}
      >
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-[0.875rem] ${tone}`}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
        {artisanId ? (
          <Link
            href={`/commercial/artisans/${artisanId}` as Route}
            aria-label={t.openFiche(a.name ?? a.title)}
            className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            {text}
          </Link>
        ) : (
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">{text}</span>
        )}
        {action(a)}
      </li>
    );
  }

  return (
    <section
      id="vos-artisans"
      aria-labelledby="a-faire"
      className="flex scroll-mt-20 flex-col gap-3.5"
    >
      <div className="flex items-baseline justify-between gap-3 px-0.5">
        <h2 id="a-faire" className="font-display text-[1.3125rem] font-bold tracking-[-0.02em]">
          {t.title}
        </h2>
        {total > 0 && (
          <span className="text-[0.8125rem] text-muted-foreground">{t.count(total)}</span>
        )}
      </div>

      {showMoney && (
        <div className="flex flex-col gap-3 rounded-[1.375rem] bg-primary p-[1.125rem] text-white shadow-[0_10px_28px_rgb(72_105_246/0.28)]">
          <span className="text-[0.6875rem] font-bold tracking-[0.08em] text-white/85 uppercase">
            {t.moneyEyebrow}
          </span>
          <div className="flex flex-col gap-1">
            <b className="font-display text-[1.375rem] leading-tight tracking-[-0.02em]">
              {t.moneyTitle(euros(money.amountCents))}
            </b>
            <span className="text-[0.875rem] leading-snug text-white/90">
              {money.kind === "infos"
                ? t.moneyMissing(
                    money.missing
                      .map((m) => fr.commercialProspects.day.todo.missing[m])
                      .join(fr.commercialProspects.day.todo.and),
                  )
                : t.moneyInvoice}
            </span>
          </div>
          <div className="flex gap-2">
            <Link
              href={
                (money.kind === "facture"
                  ? `/commercial/resultats/releve/${money.statementId}`
                  : money.missing.includes("rib")
                    ? "/commercial/demarrer#rib"
                    : "/commercial/facturation") as Route
              }
              className="flex min-h-[2.875rem] flex-1 items-center justify-center rounded-full bg-white text-[0.9375rem] font-bold text-primary-strong focus-visible:ring-4 focus-visible:ring-white/40 focus-visible:outline-none"
            >
              {money.kind === "infos" ? t.moneyComplete : t.moneyBill}
            </Link>
            <button
              type="button"
              onClick={() => {
                setMoneyLater(true);
                try {
                  window.localStorage.setItem(laterKey, today);
                } catch {
                  // stockage indisponible : le choix vaut pour cette page
                }
              }}
              className="min-h-[2.875rem] rounded-full border border-white/40 px-4 text-sm font-semibold text-white"
            >
              {t.later}
            </button>
          </div>
        </div>
      )}

      {rows.length > 0 || start ? (
        <ul className="overflow-hidden rounded-[1.25rem] bg-surface shadow-card">
          {shown.map((line) => {
            if ("action" in line) return row(line.action);
            const [Icon, tone] = ICONS[line.kind as keyof typeof ICONS];
            const isOpen = opened.includes(line.kind);
            const first = line.items[0]?.name ?? "";
            return [
              <li
                key={`groupe-${line.kind}`}
                className="flex items-center gap-3 border-t border-border py-3.5 pr-3.5 pl-4 first:border-t-0"
              >
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-[0.875rem] ${tone}`}
                >
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <b className="text-[0.9375rem]">{t.group[line.kind]?.(line.items.length)}</b>
                  <span className="text-[0.8125rem] leading-snug text-muted-foreground">
                    {t.groupReason[line.kind]?.(first)}
                  </span>
                </span>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpened((list) =>
                      isOpen ? list.filter((k) => k !== line.kind) : [...list, line.kind],
                    )
                  }
                  className={pill}
                >
                  {isOpen ? t.groupClose : t.groupOpen}
                </button>
              </li>,
              ...(isOpen ? line.items.map((item) => row(item, true)) : []),
            ];
          })}
          {grouped.length > SHOWN && !all && (
            <li className="border-t border-border">
              <button
                type="button"
                onClick={() => setAll(true)}
                className="flex min-h-12 w-full items-center justify-center text-sm font-semibold text-primary-strong"
              >
                {t.more(grouped.length - SHOWN)}
              </button>
            </li>
          )}
          {start && (
            <li className="border-t border-border first:border-t-0">
              <Link
                href={"/commercial/demarrer" as Route}
                className="flex items-center gap-3 px-4 py-3.5 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none focus-visible:ring-inset"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[0.875rem] bg-[#f3efff] text-[#7c3aed]">
                  <Award aria-hidden="true" className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <b className="text-[0.9375rem]">{t.startTitle(start.done, start.total)}</b>
                  <span
                    aria-hidden="true"
                    className="h-1.5 overflow-hidden rounded-full bg-[#f3efff]"
                  >
                    <span
                      className="block h-full rounded-full bg-[#7c3aed]"
                      style={{
                        width: `${Math.round((start.done / Math.max(1, start.total)) * 100)}%`,
                      }}
                    />
                  </span>
                  {start.next && (
                    <span className="text-[0.8125rem] text-muted-foreground">
                      {t.startNext(start.next)}
                    </span>
                  )}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          )}
        </ul>
      ) : (
        !showMoney && (
          <p className="rounded-[1.25rem] border border-dashed border-border-strong px-4 py-3.5 text-[0.875rem] text-label">
            {t.empty}
          </p>
        )
      )}
      <RelanceDialog alert={open} advisor={advisor} onClose={() => setOpen(null)} />
    </section>
  );
}
