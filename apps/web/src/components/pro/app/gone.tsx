"use client";

import { useEffect, useSyncExternalStore } from "react";
import { PageLoading } from "@/components/page-loading";
import { QuoteToast, type QuoteNotice } from "@/components/pro/quote-ui";
import { fr } from "@/i18n/fr";

const t = fr.pro.gone;

/** Où ramener l'artisan : la liste où se trouvait ce qui n'existe plus. */
const LISTS = {
  devis: "/pro/devis",
  chantier: "/pro/chantiers",
  demande: "/pro/demandes",
  conversation: "/pro/messages",
  depense: "/pro/depenses",
  ouvrage: "/pro/bibliotheque",
} as const;

export type GoneKind = keyof typeof LISTS;

let notice: QuoteNotice | null = null;
const listeners = new Set<() => void>();
function tell(next: QuoteNotice | null) {
  notice = next;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * À la place de la page 404 du site (F-465) : la fiche ouverte vient d'être supprimée (par
 * l'assistante, sur le téléphone, par un collègue) ou son lien est ancien. L'artisan revient à sa
 * liste, sans quitter son espace ni perdre la discussion en cours, et un message le lui dit.
 */
export function Gone({ kind }: { kind: GoneKind }) {
  useEffect(() => {
    // La fiche disparue ne reste pas dans l'historique : « Précédent » n'y ramène pas.
    window.history.replaceState(null, "", LISTS[kind]);
    window.scrollTo(0, 0);
    tell({ id: Date.now(), text: t[kind] });
  }, [kind]);
  return <PageLoading />;
}

/** Le message, posé dans la coque de l'espace : il survit au changement d'écran. */
export function GoneNotice() {
  const shown = useSyncExternalStore(
    subscribe,
    () => notice,
    () => null,
  );
  return <QuoteToast notice={shown} onClose={() => tell(null)} />;
}
