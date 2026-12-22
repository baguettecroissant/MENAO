"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";

/**
 * Fenêtre de « Besoin d'aide ? » (lot 126) : feuille en bas de l'écran sur téléphone, carte sous le
 * bouton sur ordinateur, sans quitter la page. Élément <dialog> natif : focus gardé, touche Échap.
 */
export function HelpWindow({
  title,
  lead,
  centered = false,
  placement = "corner",
  onClose,
  children,
}: {
  title: string;
  lead?: string;
  /** Confirmation : titre au milieu, sans croix (deux gestes suffisent). */
  centered?: boolean;
  /** Sur ordinateur : sous le bouton d'aide, ou au milieu de l'écran assombri. */
  placement?: "corner" | "center";
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (dialog && !dialog.open) dialog.showModal();
    // Fermée en validant : le clavier repart du bouton qui l'a ouverte.
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
      // `--demo-bar` : hauteur du bandeau de l'inscription de démonstration (ADR 0522).
      className={`m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[1.75rem] bg-surface p-0 text-foreground shadow-raised backdrop:bg-[#111728]/45 sm:w-[25rem] sm:rounded-[1.5rem] sm:border sm:border-border ${
        placement === "center"
          ? "sm:m-auto"
          : "sm:mt-[calc(4.625rem+var(--demo-bar,0rem))] sm:mr-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))] sm:mb-auto sm:ml-auto sm:max-h-[calc(100dvh-6rem-var(--demo-bar,0rem))] sm:backdrop:bg-transparent"
      }`}
    >
      <span
        aria-hidden="true"
        className="mx-auto mt-3 block h-[5px] w-10 rounded-pill bg-border-strong sm:hidden"
      />
      <div className="flex flex-col gap-4 px-5 pt-4 pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:p-6">
        {centered ? (
          children
        ) : (
          <>
            <div className="flex items-start gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h2
                  id={titleId}
                  className="font-display text-[1.625rem] leading-[1.1] font-bold tracking-tight"
                >
                  {title}
                </h2>
                {lead && <p className="text-[0.90625rem] leading-snug text-label">{lead}</p>}
              </div>
              <button
                type="button"
                onClick={() => ref.current?.close()}
                aria-label={fr.pro.signupHelp.close}
                className={`flex size-9 shrink-0 items-center justify-center rounded-full bg-background hover:bg-border ${focusRing}`}
              >
                <X aria-hidden="true" className="size-[1.0625rem]" />
              </button>
            </div>
            {children}
          </>
        )}
        {centered && (
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
        )}
      </div>
    </dialog>
  );
}
