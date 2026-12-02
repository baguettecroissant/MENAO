import type { ReactNode } from "react";
import { SiteAnalytics } from "@/components/site/analytics";
import { appTheme } from "@/lib/fonts";

/**
 * Connexion, inscription, mot de passe oublié et vérification de l'e-mail (F-228, ADR 0426) :
 * hors de la coque du site, pour un en-tête réduit au logo. Chaque page pose sa propre coque
 * (`AuthPage`).
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${appTheme} flex flex-1 flex-col`}>
      {children}
      <SiteAnalytics />
    </div>
  );
}
