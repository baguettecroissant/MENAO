"use client";

import { daysUntilLaunch, openingDay, openingLabel } from "@menao/core";
import { Check, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useSyncExternalStore } from "react";
import { LogoMark } from "@/components/brand/logo";
import { fr } from "@/i18n/fr";
import { subscribeLaunchAlert, type LaunchAlertState } from "@/lib/site/launch-actions";

const t = fr.launch;
const GOLD = "#F4B740";

const noop = () => () => {};
/** Jours restants calculés dans le navigateur (pages en cache) ; rien côté serveur. */
function useDaysLeft(opensAt: string): number | null {
  return useSyncExternalStore(
    noop,
    () => daysUntilLaunch(new Date(), openingDay(opensAt)),
    () => null,
  );
}

/**
 * Annonce du lancement (lot 110, piste B, F-283) : jours restants, « Rendez-vous le 1er avril »,
 * ce qui attend le particulier et « Me prévenir ». Carte sombre, utilisée dans la fenêtre de la
 * recherche et sur les pages où les demandes sont fermées. Date d'ouverture lue dans la base et
 * projet en cours gardé avec l'alerte (lot 117, ADR 0501).
 */
export function LaunchAnnouncement({
  opensAt,
  projectId,
  titleId,
  onClose,
  className = "",
}: {
  opensAt: string;
  projectId?: string;
  titleId?: string;
  onClose?: () => void;
  className?: string;
}) {
  const days = useDaysLeft(opensAt);
  const emailId = useId();
  const [state, action, pending] = useActionState<LaunchAlertState, FormData>(
    subscribeLaunchAlert,
    {},
  );

  return (
    <div
      className={`relative flex flex-col gap-5 overflow-hidden rounded-[1.875rem] bg-[radial-gradient(120%_90%_at_100%_0%,#2a3f9e_0%,#0d1430_62%)] p-6 text-left text-white sm:p-8 ${onClose ? "" : "shadow-[0_40px_80px_-30px_rgb(13_20_48/0.65)]"} ${className}`}
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          title={t.close}
          className="absolute top-4 right-4 flex size-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:ring-4 focus-visible:ring-white/30 focus-visible:outline-none sm:top-5 sm:right-5"
        >
          <X aria-hidden="true" className="size-[1.125rem]" />
        </button>
      )}

      <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-white px-3 py-1.5">
        <LogoMark className="h-4 w-[1.15rem]" />
        <span className="text-[0.9375rem] leading-none font-semibold tracking-[-0.03em] text-[#111728]">
          menao
        </span>
      </span>

      {days !== null && days > 0 && (
        <div className="flex items-center gap-3.5">
          <span className="flex gap-1.5 sm:gap-2" aria-hidden="true">
            {String(days)
              .split("")
              .map((digit, i) => (
                <span
                  key={i}
                  className="inline-flex h-16 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 font-display text-[2.5rem] font-extrabold sm:h-[4.875rem] sm:w-[3.875rem] sm:text-5xl"
                >
                  {digit}
                </span>
              ))}
          </span>
          <span className="sr-only">{days}</span>
          <span className="max-w-[8rem] text-[0.9375rem] leading-tight font-bold text-white/80 sm:text-base">
            {t.daysLeft(days)}
          </span>
        </div>
      )}

      <h2
        id={titleId}
        className="font-display text-[1.875rem] leading-[1.02] font-extrabold tracking-tight sm:text-[2.125rem]"
      >
        {t.requestsTitleBefore}
        <span style={{ color: GOLD }}>{openingLabel(opensAt, false)}</span>
        {t.requestsTitleAfter}
      </h2>

      <div className="flex flex-col gap-2.5">
        <p className="text-[0.9375rem] leading-normal text-white/80">
          {t.requestsText(openingLabel(opensAt))}
        </p>
        <ul className="flex flex-col gap-2">
          {t.promises.map((promise) => (
            <li key={promise} className="flex items-center gap-2.5 text-[0.9375rem]">
              <span
                className="flex size-5 shrink-0 items-center justify-center rounded-full"
                style={{ background: GOLD }}
              >
                <Check aria-hidden="true" strokeWidth={3.4} className="size-3 text-white" />
              </span>
              {promise}
            </li>
          ))}
        </ul>
      </div>

      {state.done ? (
        <p
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-white/15 bg-white/10 p-4 text-[0.9375rem] font-semibold"
        >
          <Check
            aria-hidden="true"
            className="mt-0.5 size-[1.125rem] shrink-0"
            style={{ color: GOLD }}
          />
          {projectId
            ? t.notifyDoneProject(openingLabel(opensAt, false))
            : t.notifyDone(openingLabel(opensAt, false))}
        </p>
      ) : (
        <form action={action} className="flex flex-col gap-2">
          {projectId && <input type="hidden" name="projectId" value={projectId} />}
          <label htmlFor={emailId} className="sr-only">
            {t.emailLabel}
          </label>
          <div className="flex gap-2 rounded-full border border-white/20 bg-white/[0.08] p-1.5 focus-within:border-white/50">
            <input
              id={emailId}
              name="email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              defaultValue={state.email}
              placeholder={t.emailPlaceholder}
              aria-invalid={state.error ? true : undefined}
              className="min-w-0 flex-1 bg-transparent px-3.5 text-base text-white placeholder:text-white/55 focus:outline-none"
            />
            <button
              type="submit"
              disabled={pending}
              className="shrink-0 rounded-full bg-[#4869f6] px-4 py-2.5 text-[0.9375rem] font-bold whitespace-nowrap text-white hover:bg-[#3a5bec] focus-visible:ring-4 focus-visible:ring-white/30 focus-visible:outline-none disabled:opacity-70 sm:px-5"
            >
              {pending ? t.notifyPending : t.notify}
            </button>
          </div>
          {state.error ? (
            <p role="alert" className="px-3 text-sm font-semibold text-[#ffb4a8]">
              {state.error}
            </p>
          ) : (
            <p className="px-3 text-xs text-white/60">{t.notifyNote}</p>
          )}
        </form>
      )}

      <p className="text-sm text-white/70">
        {t.artisanQuestion}{" "}
        <Link
          href="/pro"
          className="font-bold text-white underline underline-offset-[3px] hover:text-white/85"
        >
          {t.artisanLink}
        </Link>
      </p>
    </div>
  );
}

/** Fenêtre de l'annonce : en bas de l'écran sur téléphone, centrée sur ordinateur. */
export function LaunchDialog({
  open,
  onClose,
  opensAt,
  projectId,
}: {
  open: boolean;
  onClose: () => void;
  opensAt: string;
  projectId?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-0 mx-auto mt-auto mb-[max(0.75rem,env(safe-area-inset-bottom))] max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-[32.5rem] overflow-y-auto bg-transparent p-0 backdrop:bg-[#0b1230]/55 backdrop:backdrop-blur-[2px] sm:m-auto"
    >
      {open && (
        <LaunchAnnouncement
          opensAt={opensAt}
          projectId={projectId}
          titleId={titleId}
          onClose={onClose}
        />
      )}
    </dialog>
  );
}
