"use client";

import { MoreVertical, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import { fr } from "@/i18n/fr";

const t = fr.commercialField.start.install;
/** « Plus tard » : l'invitation revient après ce délai. */
const LATER_KEY = "menao_ecran_plus_tard";
const LATER_MS = 3 * 24 * 60 * 60 * 1000;
/** Laisse l'écran s'afficher avant de proposer. */
const DELAY_MS = 1500;

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };
type Mode = "android" | "ios" | "autre";

/**
 * Invitation à mettre MENAO sur l'écran d'accueil (F-327, ADR 0394) : sur téléphone, tant que le
 * conseiller ouvre son espace dans le navigateur et ne l'a jamais ouvert depuis l'icône. Android
 * avec Chrome : le bouton ouvre l'installation du navigateur. iPhone : les deux gestes de Safari.
 * « Plus tard » la cache 3 jours ; rien n'est envoyé.
 */
export function InstallPrompt() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [event, setEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const phone = window.matchMedia("(max-width: 1023px) and (pointer: coarse)").matches;
    if (standalone || !phone) return;
    try {
      const later = Number(localStorage.getItem(LATER_KEY) ?? 0);
      if (Date.now() - later < LATER_MS) return;
    } catch {
      // Stockage indisponible : on propose quand même.
    }
    const ios =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      setMode("android");
    };
    const onInstalled = () => setMode(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const timer = window.setTimeout(() => {
      setMode((current) => current ?? (ios ? "ios" : "autre"));
    }, DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!mode) return null;

  const later = () => {
    try {
      localStorage.setItem(LATER_KEY, String(Date.now()));
    } catch {
      // Rien à garder : elle reviendra à la prochaine ouverture.
    }
    setMode(null);
  };

  const install = async () => {
    if (!event) return;
    await event.prompt();
    await event.userChoice;
    setEvent(null);
    setMode(null);
  };

  const step = (n: number, children: ReactNode) => (
    <li className="flex items-center gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary-strong">
        {n}
      </span>
      <span className="text-[0.9375rem] leading-snug">{children}</span>
    </li>
  );
  const icon = (Icon: typeof Share) => (
    <span className="mx-0.5 inline-flex size-7 items-center justify-center rounded-lg border border-border bg-background align-middle">
      <Icon aria-hidden="true" className="size-4 text-primary-strong" />
    </span>
  );

  return (
    <section
      role="dialog"
      aria-labelledby="installer-titre"
      className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex flex-col gap-4 rounded-[1.5rem] border border-border bg-surface p-5 shadow-raised motion-safe:animate-menao-rise lg:hidden"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[0.875rem] bg-foreground">
          <LogoMark className="size-7" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id="installer-titre" className="text-[1.0625rem] leading-tight font-bold">
            {t.title}
          </h2>
          <p className="text-sm text-muted-foreground">{t.text}</p>
        </div>
        <button
          type="button"
          onClick={later}
          aria-label={t.close}
          className="-mt-1 -mr-1 flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      {mode === "ios" ? (
        <ol className="flex flex-col gap-3">
          {step(
            1,
            <>
              {t.ios.share[0]}
              {icon(Share)}
              {t.ios.share[1]}
            </>,
          )}
          {step(
            2,
            <>
              {t.ios.add[0]}
              {icon(SquarePlus)}
              {t.ios.add[1]}
            </>,
          )}
          {step(3, t.ios.confirm)}
        </ol>
      ) : mode === "autre" ? (
        <ol className="flex flex-col gap-3">
          {step(
            1,
            <>
              {t.other.menu[0]}
              {icon(MoreVertical)}
              {t.other.menu[1]}
            </>,
          )}
          {step(2, t.other.add)}
        </ol>
      ) : null}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={later}
          className="min-h-12 flex-1 rounded-full border border-border text-[0.9375rem] font-semibold"
        >
          {t.later}
        </button>
        {mode === "android" && (
          <button
            type="button"
            onClick={() => void install()}
            className="min-h-12 flex-[2] rounded-full bg-primary text-[0.9375rem] font-semibold text-primary-foreground"
          >
            {t.install}
          </button>
        )}
      </div>
    </section>
  );
}
