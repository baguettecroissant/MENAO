import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import { appTheme } from "@/lib/fonts";
import { sharedAs } from "@/lib/site/images";
import { IN_APP_SCRIPT } from "@/lib/site/in-app";
import { SITE_URL, indexingAllowed } from "@/lib/site/seo";
import { STYLE_RECOVERY_SCRIPT } from "@/lib/style-recovery";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: fr.meta.title,
  description: fr.meta.description,
  // Aperçu des liens partagés (WhatsApp, réseaux sociaux, SMS) : carte MENAO par défaut. Sans titre ni
  // description ici, sinon toutes les pages partageraient ceux de l'accueil (ADR 0541).
  ...sharedAs("menao"),
  // Staging et aperçus : jamais indexés (voir lib/site/seo.ts).
  robots: indexingAllowed ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#4869f6" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Refonte « Nette » (ADR 0261) : Inter et Inter Tight sur tout le site, site public compris
    // (polices auto-hébergées par next/font, aucun appel à Google côté visiteur).
    // `data-in-app` arrive avant l'hydratation (lib/site/in-app.ts) : React ne le signale pas.
    <html lang="fr" className={appTheme} suppressHydrationWarning>
      <head>
        {/* Feuille de style d'une ancienne version introuvable : un rechargement (ADR 0486). */}
        <script dangerouslySetInnerHTML={{ __html: STYLE_RECOVERY_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: IN_APP_SCRIPT }} />
      </head>
      {/* Pas de hauteur minimale à l'impression : une feuille blanche suivait les documents A4. */}
      <body className="flex min-h-dvh flex-col print:min-h-0">{children}</body>
    </html>
  );
}
