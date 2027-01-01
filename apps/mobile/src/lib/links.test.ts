import { describe, expect, it } from "vitest";
import { appRouteForSitePath, sitePageForPath } from "./links";

const ID = "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b";

describe("liens des notifications vers les écrans de l'application", () => {
  it("ouvre l'écran qui correspond à la page du site", () => {
    expect(appRouteForSitePath(`/mon-espace/chantiers/${ID}`)).toBe(`/chantier/${ID}`);
    expect(appRouteForSitePath(`/mon-espace/chantiers/${ID}/solde`)).toBe(`/chantier/${ID}/solde`);
    expect(appRouteForSitePath(`/mon-espace/chantiers/${ID}/avis`)).toBe(`/chantier/${ID}/avis`);
    expect(appRouteForSitePath(`/mon-espace/devis/${ID}`)).toBe(`/devis/${ID}`);
    expect(appRouteForSitePath(`/mon-espace/devis/${ID}/acompte`)).toBe(`/devis/${ID}/acompte`);
    expect(appRouteForSitePath(`/mon-espace/messages/${ID}`)).toBe(`/conversation/${ID}`);
    expect(appRouteForSitePath("/mon-espace/documents")).toBe("/documents");
    expect(appRouteForSitePath("/compte")).toBe("/compte");
    expect(appRouteForSitePath("/mon-espace")).toBe("/accueil");
    expect(appRouteForSitePath("/notifications")).toBe("/notifications");
    expect(appRouteForSitePath(`/signalements/${ID}`)).toBe(`/signalement/${ID}`);
    expect(appRouteForSitePath("/finaliser-compte")).toBe("/finaliser-compte");
    expect(appRouteForSitePath("/contact")).toBe("/contact");
  });

  it("ouvre les écrans de l'espace artisan, sans renvoi vers le site", () => {
    expect(appRouteForSitePath("/pro/tableau-de-bord")).toBe("/pro");
    expect(appRouteForSitePath("/pro/tableau-de-bord?assistante=1")).toBe("/pro-assistante");
    expect(appRouteForSitePath("/pro/tableau-de-bord?assistante=journal")).toBe(
      "/pro-prepare?vue=journal",
    );
    expect(appRouteForSitePath("/pro/tableau-de-bord?assistante=appel")).toBe("/pro-appel");
    expect(appRouteForSitePath("/pro/tableau-de-bord?assistante=pret")).toBe(
      "/pro-prepare?vue=pret",
    );
    expect(appRouteForSitePath("/pro/tableau-de-bord?assistante=habitudes")).toBe(
      "/pro-assistante?habitudes=1",
    );
    expect(appRouteForSitePath("/pro/tableau-de-bord?assistante=reglages")).toBe(
      "/pro-assistante?reglages=1",
    );
    // Jamais une question ni un accord repris d'un lien.
    expect(appRouteForSitePath("/pro/tableau-de-bord?assistante=appel&repondre=1")).toBe("/pro");
    expect(appRouteForSitePath("/pro/tableau-de-bord?assistante=journal&accord=1")).toBe("/pro");
    expect(appRouteForSitePath("/pro/demandes")).toBe("/pro-demandes");
    expect(appRouteForSitePath(`/pro/demandes/${ID}`)).toBe(`/opportunite/${ID}`);
    expect(appRouteForSitePath("/pro/chantiers")).toBe("/pro/chantiers");
    expect(appRouteForSitePath("/pro/devis")).toBe("/pro/argent?vue=devis");
    expect(appRouteForSitePath("/pro/profil")).toBe("/pro-vitrine");
    expect(appRouteForSitePath("/pro/partager")).toBe("/pro-partager");
    expect(appRouteForSitePath("/pro/entreprise")).toBe("/pro-mon-entreprise");
    expect(appRouteForSitePath("/pro/mon-profil")).toBe("/compte");
    expect(appRouteForSitePath("/pro/agenda")).toBe("/pro-agenda");
    expect(appRouteForSitePath(`/pro/chantiers/${ID}`)).toBe(`/pro-chantier/${ID}`);
    expect(appRouteForSitePath(`/pro/chantiers/${ID}/devis`)).toBe(`/pro-chantier/${ID}/devis`);
    expect(appRouteForSitePath("/pro/messages")).toBe("/pro-messages");
    expect(appRouteForSitePath(`/pro/messages/${ID}`)).toBe(`/conversation/${ID}`);
    expect(appRouteForSitePath("/pro/avis")).toBe("/pro-avis");
    expect(appRouteForSitePath("/pro/grade")).toBe("/pro-grade");
    expect(appRouteForSitePath("/pro/onboarding/formule#agents")).toBe("/pro-formule");
    expect(appRouteForSitePath("/recherche/22222222-2222-4222-8222-222222222222/artisans")).toBe(
      "/projet/22222222-2222-4222-8222-222222222222/artisans",
    );
    expect(appRouteForSitePath("/pro/agenda/disponibilites")).toBe("/pro-disponibilites");
    expect(appRouteForSitePath("/pro/factures")).toBe("/pro/argent?vue=factures");
    expect(appRouteForSitePath("/pro/depenses")).toBe("/pro/argent?vue=depenses");
    expect(appRouteForSitePath("/pro/onboarding")).toBe("/pro");
    expect(appRouteForSitePath("/pro/bienvenue")).toBe("/pro-bienvenue");
    expect(appRouteForSitePath("/pro/onboarding/documents")).toBe("/pro-documents");
    expect(appRouteForSitePath("/pro/onboarding/documents/assureur")).toBe("/pro-assureur");
    expect(appRouteForSitePath("/pro/onboarding/profil")).toBe("/pro-profil-public");
    expect(appRouteForSitePath("/pro/onboarding/paiements")).toBe("/pro-paiements");
    expect(appRouteForSitePath("/pro/onboarding/entreprise")).toBe("/pro-entreprise");
    expect(appRouteForSitePath("/pro/onboarding/metiers")).toBe("/pro-metiers");
    expect(appRouteForSitePath("/pro/onboarding/zone")).toBe("/pro-zone");
    expect(appRouteForSitePath("/pro/onboarding/attestations")).toBe("/pro-documents");
    // Argent rangé comme sur le site (ADR 0447) : suivi sous la vue d'ensemble, ouvrages dans Devis.
    expect(appRouteForSitePath("/pro/argent")).toBe("/pro/argent");
    expect(appRouteForSitePath("/pro/suivi")).toBe("/pro/argent");
    expect(appRouteForSitePath("/pro/bibliotheque")).toBe("/pro/argent?vue=bibliotheque");
    // « Mes réglages de devis » (lot 116) : l'ancien « Mes paiements » ouvre « Mes conditions » ;
    // les paiements en ligne (Stripe) gardent leur écran.
    expect(appRouteForSitePath("/pro/devis/reglages")).toBe("/pro-reglages-devis");
    expect(appRouteForSitePath("/pro/devis/reglages?bloc=conditions")).toBe("/pro-reglages-devis");
    expect(appRouteForSitePath("/pro/paiements")).toBe("/pro-reglages-devis/conditions");
    expect(appRouteForSitePath("/pro/onboarding/paiements")).toBe("/pro-paiements");
    expect(appRouteForSitePath("/pro/comptable")).toBe("/pro-comptable");
    expect(appRouteForSitePath("/pro/clients")).toBe("/pro/argent?vue=clients");
    expect(appRouteForSitePath("/pro/argent/solde")).toBe("/pro-solde");
    expect(appRouteForSitePath("/pro/secretaire")).toBe("/pro-secretaire");
    expect(appRouteForSitePath("/pro/secretaire/brancher")).toBe("/pro-secretaire-brancher");
    expect(appRouteForSitePath("/pro/secretaire/appels/00000000-0000-4000-8000-000000000001")).toBe(
      "/pro-secretaire-appel?id=00000000-0000-4000-8000-000000000001",
    );
    expect(appRouteForSitePath("/pro/equipe")).toBe("/pro-equipe");
    expect(appRouteForSitePath(`/echanges/${ID}`)).toBe(`/echanges/${ID}`);
  });

  it("ignore les paramètres et la barre finale", () => {
    expect(appRouteForSitePath(`/mon-espace/devis/${ID}?signature=terminee`)).toBe(`/devis/${ID}`);
    expect(appRouteForSitePath(`/mon-espace/chantiers/${ID}/`)).toBe(`/chantier/${ID}`);
  });

  it("laisse sur le site les pages sans écran dans l'application", () => {
    expect(appRouteForSitePath(`/mon-espace/chantiers/${ID}/signaler/plus`)).toBeNull();
    expect(appRouteForSitePath("/mon-espace/chantiers/pas-un-identifiant")).toBeNull();
  });

  it("« C'est ouvert » : l'accueil du site mène à la saisie, la demande préparée au site", () => {
    expect(appRouteForSitePath("/")).toBe("/recherche");
    expect(appRouteForSitePath(`/recherche/${ID}/artisans`)).toBe(`/projet/${ID}/artisans`);
    const token = "a".repeat(64);
    expect(appRouteForSitePath(`/demande-preparee/${token}`)).toBeNull();
    expect(sitePageForPath(`/demande-preparee/${token}?utm=x`)).toBe(`/demande-preparee/${token}`);
    expect(sitePageForPath("/demande-preparee/court")).toBeNull();
    expect(sitePageForPath("/mon-espace")).toBeNull();
  });
});
