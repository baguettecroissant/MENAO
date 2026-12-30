import { describe, expect, it } from "vitest";
import {
  ROLES,
  appSpaceForRole,
  homePathForRole,
  isAdmin,
  isCommercialDemoAccount,
  isRole,
  isTeam,
  roleFromAppMetadata,
  sessionRoleOutdated,
} from "../src/roles";

describe("rôles", () => {
  it("liste les rôles de la spécification (§3), les commerciaux (ADR 0205) et ceux de l'équipe (ADR 0286, 0640)", () => {
    expect(ROLES).toEqual([
      "particulier",
      "artisan",
      "artisan_en_attente",
      "admin",
      "support",
      "commercial",
      "verification",
      "responsable_commercial",
      "marketing",
      "comptabilite",
      "visiteur",
    ]);
  });

  it("reconnaît un rôle valide et rejette le reste", () => {
    expect(isRole("artisan")).toBe(true);
    expect(isRole("superadmin")).toBe(false);
    expect(isRole(undefined)).toBe(false);
    expect(isRole(42)).toBe(false);
  });

  it("isTeam couvre tous les accès du back-office (ADR 0286, 0640)", () => {
    expect(isTeam("responsable_commercial")).toBe(true);
    expect(isTeam("marketing")).toBe(true);
    expect(isTeam("comptabilite")).toBe(true);
    expect(isTeam("admin")).toBe(true);
    expect(isTeam("support")).toBe(true);
    expect(isTeam("verification")).toBe(true);
    expect(isTeam("commercial")).toBe(false);
    expect(isTeam("artisan")).toBe(false);
  });

  it("isAdmin ne couvre que admin", () => {
    expect(isAdmin("admin")).toBe(true);
    expect(isAdmin("support")).toBe(false);
  });
});

describe("isCommercialDemoAccount (ADR 0544)", () => {
  it("demande le rôle « commercial » et la marque du serveur", () => {
    expect(isCommercialDemoAccount({ role: "commercial", commercial_demo: true })).toBe(true);
  });

  it("refuse un vrai commercial, un autre rôle et une marque qui n'est pas vraie", () => {
    expect(isCommercialDemoAccount({ role: "commercial" })).toBe(false);
    expect(isCommercialDemoAccount({ role: "admin", commercial_demo: true })).toBe(false);
    expect(isCommercialDemoAccount({ role: "commercial", commercial_demo: "true" })).toBe(false);
    expect(isCommercialDemoAccount(null)).toBe(false);
  });
});

describe("roleFromAppMetadata", () => {
  it("lit le rôle dans app_metadata", () => {
    expect(roleFromAppMetadata({ role: "artisan_en_attente" })).toBe("artisan_en_attente");
  });

  it("retombe sur visiteur si le rôle est absent ou inconnu", () => {
    expect(roleFromAppMetadata(undefined)).toBe("visiteur");
    expect(roleFromAppMetadata({})).toBe("visiteur");
    expect(roleFromAppMetadata({ role: "root" })).toBe("visiteur");
  });
});

describe("homePathForRole", () => {
  it("envoie les artisans vers leur onboarding, les autres vers leur espace", () => {
    expect(homePathForRole("artisan_en_attente")).toBe("/pro/onboarding");
    expect(homePathForRole("artisan")).toBe("/pro/tableau-de-bord");
    expect(homePathForRole("particulier")).toBe("/mon-espace");
    expect(homePathForRole("admin")).toBe("/admin");
    expect(homePathForRole("support")).toBe("/admin");
    expect(homePathForRole("verification")).toBe("/admin");
    expect(homePathForRole("comptabilite")).toBe("/admin");
    expect(homePathForRole("commercial")).toBe("/commercial/demarrer?arrivee=1");
    expect(homePathForRole("visiteur")).toBe("/connexion");
  });
});

describe("appSpaceForRole (application native)", () => {
  it("visiteurs et particuliers partagent l'espace client ; l'équipe utilise le back-office web", () => {
    expect(appSpaceForRole("visiteur")).toBe("client");
    expect(appSpaceForRole("particulier")).toBe("client");
    expect(appSpaceForRole("artisan")).toBe("artisan");
    expect(appSpaceForRole("artisan_en_attente")).toBe("artisan");
    expect(appSpaceForRole("admin")).toBe("equipe");
    expect(appSpaceForRole("support")).toBe("equipe");
    expect(appSpaceForRole("verification")).toBe("equipe");
    // Commercial (ADR 0205) : son espace est sur le site.
    expect(appSpaceForRole("commercial")).toBe("equipe");
  });
});

describe("rôle de la session périmé après la validation (ADR 0371)", () => {
  it("jeton « en attente » alors que le dossier est validé, suspendu ou radié", () => {
    expect(sessionRoleOutdated("artisan_en_attente", "valide")).toBe(true);
    expect(sessionRoleOutdated("artisan_en_attente", "suspendu")).toBe(true);
    expect(sessionRoleOutdated("artisan_en_attente", "radie")).toBe(true);
  });

  it("rien à renouveler pendant l'inscription, ni pour un rôle déjà à jour", () => {
    expect(sessionRoleOutdated("artisan_en_attente", "brouillon")).toBe(false);
    expect(sessionRoleOutdated("artisan_en_attente", "en_verification")).toBe(false);
    expect(sessionRoleOutdated("artisan_en_attente", "refuse")).toBe(false);
    expect(sessionRoleOutdated("artisan_en_attente", null)).toBe(false);
    expect(sessionRoleOutdated("artisan", "valide")).toBe(false);
  });
});
