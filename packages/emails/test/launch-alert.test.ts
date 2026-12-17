import { describe, expect, it } from "vitest";
import {
  LAUNCH_ALERT_EMAIL_FOOTER,
  launchAlertContent,
  launchAlertPush,
} from "../src/launch-alert.ts";
import { renderLaunchAlert } from "../src/render.tsx";

const site = "https://menao.example/";
const kept = {
  firstName: "Camille",
  path: "/demande-preparee/abc123",
  tradeLabel: "Plombier",
  summary: "Fuite sous l'évier de la cuisine.",
  city: "Le Cannet",
};

describe("« C'est ouvert » (lot 117, ADR 0501)", () => {
  it("projet gardé : métier et commune, résumé en citation, lien pour le reprendre", () => {
    const c = launchAlertContent(kept, site);
    expect(c.subject).toBe("C'est ouvert : envoyez votre demande sur MENAO");
    expect(c.paragraphs).toEqual([
      "Bonjour Camille,",
      "Les demandes de devis sont ouvertes sur MENAO.",
      "Votre projet est gardé : Plombier au Cannet.",
    ]);
    expect(c.quote).toBe("Fuite sous l'évier de la cuisine.");
    expect(c.cta).toEqual({
      label: "Reprendre mon projet",
      url: "https://menao.example/demande-preparee/abc123",
    });
  });

  it("sans projet gardé ni prénom : décrire son projet depuis l'accueil", () => {
    const c = launchAlertContent(
      {
        firstName: null,
        path: "/",
        tradeLabel: "Plombier",
        summary: "Ancien projet",
        city: "Nice",
      },
      site,
    );
    expect(c.paragraphs).toEqual(["Bonjour,", "Les demandes de devis sont ouvertes sur MENAO."]);
    expect(c.quote).toBeNull();
    expect(c.cta).toEqual({ label: "Décrire mon projet", url: "https://menao.example/" });
  });

  it("projet gardé sans métier ni commune ; lien hors du site écarté", () => {
    const c = launchAlertContent(
      { ...kept, tradeLabel: null, city: "  ", summary: null },
      "https://menao.example",
    );
    expect(c.paragraphs[2]).toBe("Votre projet est gardé.");
    expect(c.quote).toBeNull();
    expect(launchAlertContent({ ...kept, path: "//autre.example/x" }, site).cta).toEqual({
      label: "Décrire mon projet",
      url: "https://menao.example/",
    });
  });

  it("e-mail rendu : pied de page de l'alerte, sans lien vers les préférences", () => {
    const email = renderLaunchAlert(kept, site);
    expect(email.subject).toBe("C'est ouvert : envoyez votre demande sur MENAO");
    expect(email.text).toContain(LAUNCH_ALERT_EMAIL_FOOTER);
    expect(email.text).toContain("https://menao.example/demande-preparee/abc123");
    expect(email.html).toContain("Reprendre mon projet");
    expect(email.html).not.toContain("/notifications");
  });

  it("push : titre et texte courts, page du projet gardé", () => {
    expect(launchAlertPush("/recherche/p1/artisans")).toEqual({
      title: "C'est ouvert",
      body: "Les demandes de devis sont ouvertes sur MENAO.",
      link: "/recherche/p1/artisans",
    });
    expect(launchAlertPush("https://autre.example").link).toBe("/");
  });
});
