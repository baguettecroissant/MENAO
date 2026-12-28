"use client";

import { Plus } from "lucide-react";
import { openQuickActions } from "@/components/app-shell/quick-event";
import { fr } from "@/i18n/fr";

/** « Nouveau » de l'accueil, sur ordinateur ; le téléphone a le « + » de sa barre du bas (F-454). */
export function NewButton() {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={(event) => openQuickActions(event.currentTarget)}
      className="hidden min-h-13 items-center gap-2.5 rounded-pill bg-primary px-6 text-lg font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none lg:inline-flex"
    >
      <Plus aria-hidden="true" className="size-5" strokeWidth={2.4} />
      {fr.pro.quick.open}
    </button>
  );
}
