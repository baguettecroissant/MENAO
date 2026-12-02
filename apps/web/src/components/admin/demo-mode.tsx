"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { fr } from "@/i18n/fr";
import { setAdminDemo } from "@/lib/admin/demo-actions";

const t = fr.admin.demo;

const AdminDemoContext = createContext(false);

/** Dit aux écrans de l'administration si le mode démonstration est actif (ADR 0423). */
export function AdminDemoProvider({ demo, children }: { demo: boolean; children: ReactNode }) {
  return <AdminDemoContext value={demo}>{children}</AdminDemoContext>;
}

/**
 * Mode démonstration actif ? Pour les écrans qui appellent un service depuis le navigateur (test de
 * vente d'un candidat) : ces appels ne passent pas par la garde du serveur.
 */
export const useAdminDemo = () => useContext(AdminDemoContext);

/**
 * Bandeau du mode démonstration (ADR 0423) : rappelle que les données sont fictives et que rien
 * n'est enregistré ; signale une action refusée (`?demo=lecture`) ; permet de quitter le mode.
 */
export function AdminDemoBanner() {
  const path = usePathname();
  const blocked = useSearchParams().get("demo") === "lecture";
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-example-soft px-4 py-2 text-sm text-example-strong"
    >
      <span>
        <span className="font-semibold">{t.bannerTitle}</span> {t.banner}
      </span>
      {blocked && <span className="font-semibold">{t.blocked}</span>}
      <form action={setAdminDemo}>
        <input type="hidden" name="retour" value={path} />
        <button type="submit" className="font-semibold underline underline-offset-2">
          {t.leave}
        </button>
      </form>
    </div>
  );
}

/**
 * Interrupteur « Démonstration », en bas à droite de chaque écran de l'administration (admins
 * seulement) : un clic remplace les données par des exemples, un autre revient aux vraies.
 */
export function AdminDemoToggle({ active }: { active: boolean }) {
  const path = usePathname();
  return (
    <form action={setAdminDemo} className="fixed right-4 bottom-4 z-40 print:hidden">
      <input type="hidden" name="retour" value={path} />
      {!active && <input type="hidden" name="demo" value="on" />}
      <button
        type="submit"
        role="switch"
        aria-checked={active}
        title={active ? t.leave : t.enter}
        className="flex items-center gap-2.5 rounded-pill border border-border bg-surface py-2 pr-4 pl-2.5 text-sm font-semibold shadow-raised outline-none hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20"
      >
        <span
          aria-hidden="true"
          className={`relative h-5 w-9 rounded-full transition-colors ${active ? "bg-primary" : "bg-border-strong"}`}
        >
          <span
            className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${active ? "left-[1.125rem]" : "left-0.5"}`}
          />
        </span>
        {t.toggle}
      </button>
    </form>
  );
}
