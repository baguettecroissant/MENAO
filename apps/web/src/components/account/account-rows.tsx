"use client";

import { ChevronRight, Laptop, Smartphone, Tablet } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { deviceLabel } from "@menao/core";
import { Drawer } from "@/components/drawer";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { revokeSession, signOutOthers } from "@/lib/account/actions";
import { formatTimeAgo } from "@/lib/format";

const t = fr.account;

export type AccountTone = "primary" | "success" | "violet" | "danger";

const TONES: Record<AccountTone, string> = {
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  violet: "bg-[#f3e8ff] text-[#7c3aed]",
  danger: "bg-danger-soft text-danger",
};

function RowBody({
  icon,
  tone,
  label,
  value,
  action,
  aside,
}: {
  /** Icône déjà dessinée (un composant ne passe pas du serveur au navigateur). */
  icon: ReactNode;
  tone: AccountTone;
  label: string;
  value: ReactNode;
  action: string;
  aside?: ReactNode;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className={`flex size-9 shrink-0 items-center justify-center rounded-[0.6875rem] ${TONES[tone]}`}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[0.9375rem] font-semibold">{label}</span>
        <span className="truncate text-[0.8125rem] text-label">{value}</span>
      </span>
      {aside}
      <span className="hidden items-center gap-1 text-sm font-semibold text-primary sm:inline-flex">
        {action}
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </>
  );
}

const rowClasses =
  "flex w-full items-center gap-3.5 border-t border-border py-3 text-left first:border-t-0 hover:bg-background/60 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:-mx-2 sm:w-[calc(100%+1rem)] sm:rounded-input sm:px-2";

/** Ligne de Mon compte qui ouvre un tiroir (un réglage à la fois, sans quitter la page). */
export function DrawerRow({
  icon,
  tone,
  label,
  value,
  action = t.rows.edit,
  title,
  aside,
  children,
}: {
  /** Icône déjà dessinée (un composant ne passe pas du serveur au navigateur). */
  icon: ReactNode;
  tone: AccountTone;
  label: string;
  value: ReactNode;
  action?: string;
  /** Titre du tiroir. */
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label={label} onClick={() => setOpen(true)} className={rowClasses}>
        <RowBody
          icon={icon}
          tone={tone}
          label={label}
          value={value}
          action={action}
          aside={aside}
        />
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title={title} backLabel={t.close} side>
        {open && children}
      </Drawer>
    </>
  );
}

/** Ligne de Mon compte qui mène ailleurs (Notifications, fiche, échanges, fichier). */
export function LinkRow({
  icon,
  tone,
  label,
  value,
  action = t.rows.open,
  href,
  download = false,
}: {
  /** Icône déjà dessinée (un composant ne passe pas du serveur au navigateur). */
  icon: ReactNode;
  tone: AccountTone;
  label: string;
  value: ReactNode;
  action?: string;
  href: Route;
  download?: boolean;
}) {
  const body = <RowBody icon={icon} tone={tone} label={label} value={value} action={action} />;
  return download ? (
    <a href={href} download aria-label={label} className={rowClasses}>
      {body}
    </a>
  ) : (
    <Link href={href} aria-label={label} className={rowClasses}>
      {body}
    </Link>
  );
}

export type AccountSession = {
  id: string;
  user_agent: string | null;
  last_active_at: string;
  current: boolean;
};

const KIND_ICONS = { phone: Smartphone, tablet: Tablet, computer: Laptop } as const;

/** « Appareils connectés » (F-322) : où le compte est ouvert, et le fermer. */
export function DevicesPanel({ sessions }: { sessions: AccountSession[] }) {
  const [list, setList] = useState(sessions);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const others = list.filter((session) => !session.current);

  function revoke(id: string) {
    startTransition(async () => {
      const { error } = await revokeSession(id);
      if (error) return setMessage({ tone: "error", text: error });
      setList((current) => current.filter((session) => session.id !== id));
      setMessage({ tone: "success", text: t.devices.revoked });
    });
  }

  function revokeOthers() {
    startTransition(async () => {
      const { error } = await signOutOthers();
      if (error) return setMessage({ tone: "error", text: error });
      setList((current) => current.filter((session) => session.current));
      setMessage({ tone: "success", text: t.devices.othersRevoked });
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <ul className="flex flex-col">
        {list.map((session) => {
          const label = deviceLabel(session.user_agent);
          const Icon = KIND_ICONS[label.kind];
          const name = [label.device, label.client].filter(Boolean).join(" · ");
          return (
            <li
              key={session.id}
              className="flex items-center gap-3.5 border-t border-border py-3 first:border-t-0"
            >
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-[0.6875rem] bg-background text-label"
              >
                <Icon className="size-[1.125rem]" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[0.9375rem] font-semibold">{name || t.devices.unknown}</span>
                <span className="text-[0.8125rem] text-label">
                  {t.devices.lastActive(formatTimeAgo(session.last_active_at))}
                </span>
              </span>
              {session.current ? (
                <span className="rounded-pill bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">
                  {t.devices.current}
                </span>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  block={false}
                  disabled={pending}
                  onClick={() => revoke(session.id)}
                  aria-label={`${t.devices.signOut} : ${name || t.devices.unknown}`}
                  className="min-h-9 px-3 text-sm"
                >
                  {t.devices.signOut}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {others.length > 0 && (
        <Button
          type="button"
          variant="secondary"
          block={false}
          disabled={pending}
          onClick={revokeOthers}
          className="self-start"
        >
          {t.devices.signOutOthers}
        </Button>
      )}
      <p className="text-[0.8125rem] text-muted-foreground">{t.devices.hint}</p>
    </div>
  );
}
