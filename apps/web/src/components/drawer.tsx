"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * Tiroir des maquettes (« bottom sheet ») : collé en bas de l'écran sur mobile, fenêtre centrée
 * sur ordinateur. Élément <dialog> natif : focus gardé dans le tiroir, touche Échap, fond assombri.
 * Un appui à côté le ferme, sauf si un champ a été modifié depuis l'ouverture (F-491) : la croix,
 * Échap et les boutons ferment toujours.
 */
export function Drawer({
  open,
  onClose,
  title,
  backLabel,
  children,
  side = false,
  holdOpen = false,
  keepText = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Lien « Retour » des maquettes, en haut à droite. */
  backLabel: string;
  children: ReactNode;
  /**
   * Sur ordinateur, panneau collé à droite sur toute la hauteur (mémo, ADR 0384) ; `wide` : plus
   * large, pour un formulaire à lignes (facture libre, F-377).
   */
  side?: boolean | "wide";
  /** Échap demande la fermeture sans fermer : le tiroir enregistre d'abord (F-481). */
  holdOpen?: boolean;
  /** Un texte est commencé : un clic à côté ne le perd pas. La croix et Échap ferment toujours. */
  keepText?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  /** Un champ a été modifié depuis l'ouverture. */
  const edited = useRef(false);
  /** L'appui a commencé sur le fond : un texte sélectionné jusqu'à côté ne ferme rien. */
  const pressedOutside = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) edited.current = false;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        // Une visionneuse posée au-dessus a sa propre fermeture.
        if (!holdOpen || event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // Clic sur le fond assombri (en dehors du contenu).
        const outside = pressedOutside.current && event.target === event.currentTarget;
        pressedOutside.current = false;
        // `holdOpen` : fermer enregistre, rien ne se perd.
        if (outside && !keepText && (holdOpen || !edited.current)) onClose();
      }}
      onInput={(event) => {
        // Une recherche ne se perd pas ; un tiroir ouvert par-dessus garde sa propre saisie.
        const field = event.target;
        if (!(field instanceof HTMLElement) || field.closest("dialog") !== ref.current) return;
        if (field instanceof HTMLInputElement && field.type === "search") return;
        edited.current = true;
      }}
      // `scroll-pb` : un champ visé au clavier ne se cache pas sous le bas collé (`DrawerFooter`).
      className={`m-0 mt-auto max-h-[90dvh] w-full max-w-none scroll-pb-28 overflow-y-auto rounded-t-[1.625rem] bg-surface p-0 text-foreground shadow-raised backdrop:bg-[#0b1230]/50 ${
        side
          ? `sm:my-0 sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-dvh sm:rounded-none sm:rounded-l-[1.375rem] ${side === "wide" ? "sm:max-w-[45rem]" : "sm:max-w-[30rem]"}`
          : "sm:m-auto sm:max-w-xl sm:rounded-[1.375rem]"
      }`}
    >
      {/* Refonte « Nette » (ADR 0255) : poignée sur téléphone, grand titre, fermeture ronde. */}
      <span
        aria-hidden="true"
        className="mx-auto mt-2.5 block h-1.5 w-10 rounded-pill bg-border-strong sm:hidden"
      />
      <div className="flex min-h-full flex-col gap-5 px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2
            id={titleId}
            className="font-display text-[1.375rem] leading-tight font-bold tracking-tight sm:text-2xl"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={backLabel}
            title={backLabel}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background text-foreground hover:bg-border focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <X aria-hidden="true" className="size-[1.125rem]" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Bas du tiroir : le bouton principal reste visible quand le contenu défile. */
export function DrawerFooter({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 mt-auto -mb-[max(1.5rem,env(safe-area-inset-bottom))] border-t border-border bg-surface px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6">
      {children}
    </div>
  );
}
