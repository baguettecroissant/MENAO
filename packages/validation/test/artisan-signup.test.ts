import { describe, expect, it } from "vitest";
import { signupZoneSchema, territoryChoiceSchema } from "../src/artisan";
import {
  artisanAccountSchema,
  artisanOAuthAccountSchema,
  artisanSignupMetadata,
  artisanSignupProfileSchema,
  emailCodeSchema,
} from "../src/artisan-signup";
import { messages } from "../src/messages";

// Données fictives : SIRET inexistant dans Sirene (vérifié : 404), domaine .test, numéro ARCEP fiction.
const profile = {
  tradeCodes: ["plombier", "climaticien", "plombier"],
  siret: "000 000 018 00010",
  isDirigeant: true,
  assujettiTva: false,
  zone: {
    mode: "rayon",
    baseLabel: "12 Avenue des Oliviers 06100 Nice",
    baseCitycode: "06088",
    lon: 7.26,
    lat: 43.72,
    radiusKm: 20,
  },
};

const account = {
  firstName: "Camille",
  lastName: "Exemple",
  phone: "06 39 98 00 02",
  email: "pro@example.test",
  password: "correct-horse-battery",
  acceptTerms: true,
  marketingOptIn: false,
};

describe("artisanSignupProfileSchema", () => {
  it("accepte le parcours et normalise SIRET et métiers", () => {
    const r = artisanSignupProfileSchema.parse(profile);
    expect(r.siret).toBe("00000001800010");
    expect(r.tradeCodes).toEqual(["plombier", "climaticien"]);
  });

  it("taille de chantiers : sur les paliers, envoyée à la base ; absente, rien n'est envoyé", () => {
    const jobRange = { minCents: 100_000, maxCents: null };
    const r = artisanSignupProfileSchema.parse({ ...profile, jobRange });
    expect(artisanSignupMetadata(r).job_range).toEqual({ min_cents: 100_000, max_cents: null });
    expect(artisanSignupMetadata(artisanSignupProfileSchema.parse(profile))).not.toHaveProperty(
      "job_range",
    );
    const wrong = { ...profile, jobRange: { minCents: 5, maxCents: null } };
    expect(artisanSignupProfileSchema.safeParse(wrong).success).toBe(false);
  });

  it("au moins un métier", () => {
    const r = artisanSignupProfileSchema.safeParse({ ...profile, tradeCodes: [] });
    expect(r.error?.issues[0]?.message).toBe(messages.tradeRequired);
  });

  it("SIRET avec mauvaise clé refusé", () => {
    const r = artisanSignupProfileSchema.safeParse({ ...profile, siret: "00000001800011" });
    expect(r.error?.issues[0]?.message).toBe(messages.siretInvalid);
  });

  it("rayon parmi les choix proposés", () => {
    const r = artisanSignupProfileSchema.safeParse({
      ...profile,
      zone: { ...profile.zone, radiusKm: 42 },
    });
    expect(r.error?.issues[0]?.message).toBe(messages.radiusInvalid);
  });

  it("réponses dirigeant et TVA obligatoires", () => {
    expect(artisanSignupProfileSchema.safeParse({ ...profile, isDirigeant: null }).success).toBe(
      false,
    );
    expect(
      artisanSignupProfileSchema.safeParse({ ...profile, assujettiTva: undefined }).success,
    ).toBe(false);
  });
});

describe("artisanSignupMetadata", () => {
  it("met les choix du parcours dans la forme lue par la base", () => {
    expect(artisanSignupMetadata(artisanSignupProfileSchema.parse(profile))).toEqual({
      trade_codes: ["plombier", "climaticien"],
      assujetti_tva: false,
      is_dirigeant: true,
      zone: {
        mode: "rayon",
        base_label: "12 Avenue des Oliviers 06100 Nice",
        base_citycode: "06088",
        lon: 7.26,
        lat: 43.72,
        radius_km: 20,
      },
    });
  });
});

describe("artisanAccountSchema", () => {
  it("accepte un compte valide et normalise le téléphone", () => {
    expect(artisanAccountSchema.parse(account).phone).toBe("+33639980002");
  });

  it("téléphone obligatoire", () => {
    const r = artisanAccountSchema.safeParse({ ...account, phone: "" });
    expect(r.error?.issues[0]?.message).toBe(messages.phoneRequired);
  });

  it("conditions d'utilisation obligatoires", () => {
    const r = artisanAccountSchema.safeParse({ ...account, acceptTerms: false });
    expect(r.error?.issues[0]?.path).toEqual(["acceptTerms"]);
  });
});

describe("artisanOAuthAccountSchema", () => {
  it("sans adresse ni mot de passe, téléphone et conditions obligatoires", () => {
    const { email: _e, password: _p, ...oauth } = account;
    expect(artisanOAuthAccountSchema.parse(oauth).phone).toBe("+33639980002");
    expect(artisanOAuthAccountSchema.safeParse({ ...oauth, phone: "" }).success).toBe(false);
    expect(artisanOAuthAccountSchema.safeParse({ ...oauth, acceptTerms: false }).success).toBe(
      false,
    );
  });
});

describe("emailCodeSchema", () => {
  it("garde les 6 chiffres", () => {
    expect(emailCodeSchema.parse({ email: " Pro@Example.test", code: "123 456" })).toEqual({
      email: "pro@example.test",
      code: "123456",
    });
    expect(
      emailCodeSchema.safeParse({ email: "pro@example.test", code: "12345" }).error?.issues[0]
        ?.message,
    ).toBe(messages.emailCodeInvalid);
  });
});

describe("zone par territoire à l'inscription (ADR 0213)", () => {
  const base = {
    baseLabel: "12 Avenue des Oliviers 06100 Nice",
    baseCitycode: "06088",
    lon: 7.26,
    lat: 43.72,
  };

  it("accepte des départements, des régions ou la France, avec l'adresse de départ", () => {
    expect(
      signupZoneSchema.parse({ ...base, mode: "departements", territories: ["06", "83", "06"] }),
    ).toMatchObject({ territories: ["06", "83"] });
    expect(
      signupZoneSchema.safeParse({ ...base, mode: "regions", territories: ["93"] }).success,
    ).toBe(true);
    expect(signupZoneSchema.safeParse({ ...base, mode: "france" }).success).toBe(true);
  });

  it("refuse une liste vide, un code inconnu ou une adresse manquante", () => {
    expect(
      signupZoneSchema.safeParse({ ...base, mode: "departements", territories: [] }).success,
    ).toBe(false);
    expect(
      signupZoneSchema.safeParse({ ...base, mode: "regions", territories: ["2A"] }).success,
    ).toBe(false);
    expect(signupZoneSchema.safeParse({ mode: "france" }).success).toBe(false);
  });

  it("garde l'adresse enregistrée : seuls les territoires sont contrôlés", () => {
    expect(territoryChoiceSchema.safeParse({ mode: "france" }).success).toBe(true);
    expect(
      territoryChoiceSchema.safeParse({ mode: "departements", territories: ["06"] }).success,
    ).toBe(true);
  });
});
