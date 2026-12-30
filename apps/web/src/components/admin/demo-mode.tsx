"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { fr } from "@/i18n/fr";
import { setAdminDemo } from "@/lib/admin/demo-actions";
import "./admin.css";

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
 * Bandeau des données d'exemple (ADR 0423, 0640) : tout est inventé et rien n'est enregistré ;
 * signale une action refusée (`?demo=lecture`) ; un geste ramène aux vraies données.
 */
export function AdminDemoBanner() {
  const path = usePathname();
  const blocked = useSearchParams().get("demo") === "lecture";
  return (
    <div role="status" className="ad-demo">
      <p>
        {blocked ? (
          <b>{t.blocked}</b>
        ) : (
          <>
            <b>{t.bannerTitle}</b> <span className="max-sm:hidden">{t.banner}</span>
          </>
        )}
      </p>
      <form action={setAdminDemo}>
        <input type="hidden" name="retour" value={path} />
        <button type="submit">{t.leave}</button>
      </form>
    </div>
  );
}

function SwitchFace({ active }: { active: boolean }) {
  // Répond au doigt tout de suite, le temps que les données arrivent.
  const { pending } = useFormStatus();
  const on = pending ? !active : active;
  return <span aria-hidden="true" className="ad-switch" data-on={on || undefined} />;
}

/**
 * Interrupteur « Données d'exemple », pour toute l'équipe (F-479) : dans le menu, et dans « Plus » sur
 * téléphone. Un geste remplit l'administration d'exemples, un autre ramène aux vraies données. Le
 * choix ne vaut que pour cet appareil.
 */
export function DemoSwitch({
  active,
  collapsed = false,
}: {
  active: boolean;
  collapsed?: boolean;
}) {
  const path = usePathname();
  return (
    <form action={setAdminDemo} className="ad-demo-switch">
      <input type="hidden" name="retour" value={path} />
      {!active && <input type="hidden" name="demo" value="on" />}
      <button
        type="submit"
        role="switch"
        aria-checked={active}
        aria-label={t.toggle}
        title={active ? t.leave : t.enter}
      >
        {!collapsed && <span>{t.toggle}</span>}
        <SwitchFace active={active} />
      </button>
    </form>
  );
}
