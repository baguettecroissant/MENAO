import { describe, expect, it } from "vitest";
import {
  appDeepLink,
  appReturnSitePath,
  appReturnUrl,
  parseAppReturn,
  type AppReturn,
} from "../src/app-return";

const ID = "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b";
const params = (query: string) => new URLSearchParams(query);

describe("retour dans l'application après une page hébergée (ADR 0060)", () => {
  it("adresse de la page de retour, sans double barre oblique", () => {
    const target: AppReturn = { screen: "devis", id: ID, state: "signature" };
    expect(appReturnUrl("https://menao.fr/", target)).toBe(
      `https://menao.fr/retour-application?ecran=devis&id=${ID}&etat=signature`,
    );
  });

  it("lit les paramètres que la page de retour reçoit", () => {
    const url = new URL(
      appReturnUrl("https://menao.fr", { screen: "chantier", id: ID, state: "paiement" }),
    );
    expect(parseAppReturn(url.searchParams)).toEqual({
      screen: "chantier",
      id: ID,
      state: "paiement",
    });
  });

  it("refuse les écrans, états ou identifiants inconnus (aucune redirection libre)", () => {
    expect(parseAppReturn(params(`ecran=admin&id=${ID}&etat=paiement`))).toBeNull();
    expect(parseAppReturn(params(`ecran=devis&id=${ID}&etat=https://exemple.com`))).toBeNull();
    expect(parseAppReturn(params("ecran=devis&id=../../connexion&etat=paiement"))).toBeNull();
    expect(parseAppReturn(params(`ecran=devis&id=${ID.toUpperCase()}&etat=paiement`))).toBeNull();
    expect(parseAppReturn(params(`ecran=devis&etat=paiement`))).toBeNull();
    expect(parseAppReturn(params(""))).toBeNull();
  });

  it("rouvre l'application sur l'écran d'origine", () => {
    expect(appDeepLink({ screen: "devis", id: ID, state: "paiement" })).toBe(
      `menao://devis/${ID}?retour=paiement`,
    );
    expect(appDeepLink({ screen: "chantier", id: ID, state: "reception" })).toBe(
      `menao://chantier/${ID}?retour=reception`,
    );
  });

  it("page équivalente du site, avec les mêmes messages de retour que sur le web", () => {
    expect(appReturnSitePath({ screen: "devis", id: ID, state: "signature" })).toBe(
      `/mon-espace/devis/${ID}?signature=terminee`,
    );
    expect(appReturnSitePath({ screen: "devis", id: ID, state: "paiement" })).toBe(
      `/mon-espace/devis/${ID}?paiement=termine`,
    );
    expect(appReturnSitePath({ screen: "devis", id: ID, state: "annule" })).toBe(
      `/mon-espace/devis/${ID}`,
    );
    expect(appReturnSitePath({ screen: "chantier", id: ID, state: "reception" })).toBe(
      `/mon-espace/chantiers/${ID}?reception=signee`,
    );
    expect(appReturnSitePath({ screen: "chantier", id: ID, state: "paiement" })).toBe(
      `/mon-espace/chantiers/${ID}?paiement=termine`,
    );
    expect(appReturnSitePath({ screen: "chantier", id: ID, state: "annule" })).toBe(
      `/mon-espace/chantiers/${ID}`,
    );
  });

  it("compte de paiement de l'artisan : retour de Stripe dans l'application (ADR 0124)", () => {
    expect(appDeepLink({ screen: "paiements", id: ID, state: "connect" })).toBe(
      `menao://paiements/${ID}?retour=connect`,
    );
    expect(appReturnSitePath({ screen: "paiements", id: ID, state: "connect" })).toBe(
      "/pro/onboarding/paiements?retour=1",
    );
    expect(appReturnSitePath({ screen: "paiements", id: ID, state: "connect_expire" })).toBe(
      "/pro/onboarding/paiements?lien=expire",
    );
    expect(
      parseAppReturn(new URLSearchParams({ ecran: "paiements", id: ID, etat: "connect" })),
    ).toEqual({ screen: "paiements", id: ID, state: "connect" });
  });
});

describe("retour sur la fiche chantier de l'artisan (signature sur place, ADR 0484)", () => {
  it("accepte l'écran pro-chantier et renvoie vers la fiche du site", () => {
    const id = "e2314000-0000-4000-8000-000000000001";
    const url = new URL(
      appReturnUrl("https://menao.fr", { screen: "pro-chantier", id, state: "signature" }),
    );
    const target = parseAppReturn(url.searchParams);
    expect(target).toEqual({ screen: "pro-chantier", id, state: "signature" });
    if (!target) throw new Error("retour non reconnu");
    expect(appReturnSitePath(target)).toBe(`/pro/chantiers/${id}`);
  });
});

describe("retour vers Mon entreprise (facture électronique, ADR 0504)", () => {
  const ID = "11111111-2222-4333-8444-555555555555";
  it("lien de l'appli sans identifiant et page du site", () => {
    const target = {
      screen: "pro-mon-entreprise" as const,
      id: ID,
      state: "facture_electronique" as const,
    };
    expect(appDeepLink(target)).toBe("menao://pro-mon-entreprise?retour=facture_electronique");
    expect(appReturnSitePath(target)).toBe("/pro/entreprise?fe=retour");
  });
  it("SIREN qui ne correspond pas : message dédié, appli et site", () => {
    const target = {
      screen: "pro-mon-entreprise" as const,
      id: ID,
      state: "facture_electronique_siren" as const,
    };
    expect(appDeepLink(target)).toBe(
      "menao://pro-mon-entreprise?retour=facture_electronique_siren",
    );
    expect(appReturnSitePath(target)).toBe("/pro/entreprise?fe=autre_siren");
  });
});
