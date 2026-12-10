import { describe, expect, it } from "vitest";
import {
  CLIENT_GAUGE_STEPS,
  SEASON_IDEAS,
  clientChantierGauge,
  clientArtisans,
  clientHeroMood,
  logementProgress,
  seasonIdeas,
  tradeDomain,
  type ChantierStatus,
  type ClientLogement,
} from "../src";

const empty: ClientLogement = {
  adresse: null,
  code_postal: null,
  ville_nom: null,
  type: null,
  etage: null,
  ascenseur: null,
  surface_m2: null,
  pieces: null,
  annee_construction: null,
  chauffage: null,
  statut: null,
};

describe("logementProgress (Mon logement, lot 96)", () => {
  it("compte quatre rubriques", () => {
    expect(logementProgress(null)).toEqual({
      done: 0,
      total: 4,
      items: { adresse: false, type: false, surface: false, chauffage: false },
    });
    expect(
      logementProgress({ ...empty, adresse: "1 rue des Essais", code_postal: "06000" }),
    ).toMatchObject({
      done: 1,
      items: { adresse: true },
    });
  });

  it("type : l'étage est demandé pour un appartement", () => {
    expect(logementProgress({ ...empty, type: "appartement" }).items.type).toBe(false);
    expect(logementProgress({ ...empty, type: "appartement", etage: 0 }).items.type).toBe(true);
    expect(logementProgress({ ...empty, type: "maison" }).items.type).toBe(true);
  });

  it("surface et année ensemble, puis chauffage", () => {
    expect(logementProgress({ ...empty, surface_m2: 68 }).items.surface).toBe(false);
    const full = logementProgress({
      ...empty,
      adresse: "1 rue des Essais",
      code_postal: "06000",
      type: "maison",
      surface_m2: 68,
      annee_construction: 1985,
      chauffage: "gaz_individuel",
    });
    expect(full.done).toBe(4);
  });
});

describe("clientChantierGauge (jauge Devis / Signé / Travaux / Réception)", () => {
  const cases: [ChantierStatus, number | null][] = [
    ["demande_envoyee", 0],
    ["rdv_planifie", 0],
    ["devis_envoye", 0],
    ["devis_en_revision", 0],
    ["devis_signe", 1],
    ["acompte_paye", 2],
    ["planifie", 2],
    ["en_cours", 2],
    ["travaux_termines", 3],
    ["reserves_a_lever", 3],
    ["receptionne", 3],
    ["cloture", 4],
    ["annule", null],
    ["devis_refuse", null],
    ["en_litige", null],
  ];
  it.each(cases)("%s → %s", (status, current) => {
    expect(clientChantierGauge(status)).toBe(current);
  });
  it("quatre étapes", () => {
    expect(CLIENT_GAUGE_STEPS).toEqual(["devis", "signe", "travaux", "reception"]);
  });
});

describe("seasonIdeas (idées de travaux du mois)", () => {
  it("quatre idées pour chaque mois, sans doublon", () => {
    for (let month = 0; month < 12; month++) {
      const ideas = seasonIdeas(month);
      expect(ideas).toHaveLength(4);
      expect(new Set(ideas.map((i) => i.id)).size).toBe(4);
    }
  });
  it("décembre : chauffage d'abord", () => {
    expect(seasonIdeas(11)[0]).toMatchObject({
      id: "chaudiere",
      trade: "plombier",
      domain: "Chauffage",
    });
  });
  it("chaque idée a un métier, un titre et une demande toute prête", () => {
    for (const idea of Object.values(SEASON_IDEAS)) {
      expect(idea.title.length).toBeGreaterThan(3);
      expect(idea.need.length).toBeGreaterThan(10);
      expect(tradeDomain(idea.trade)).not.toBeNull();
    }
  });
});

describe("tradeDomain", () => {
  it("nom du domaine d'un métier, null si inconnu", () => {
    expect(tradeDomain("plombier")).toBe("Plomberie, chauffage");
    expect(tradeDomain("inconnu")).toBeNull();
    expect(tradeDomain(null)).toBeNull();
  });
});

describe("clientArtisans (Mes artisans)", () => {
  const row = (patch: Partial<Parameters<typeof clientArtisans>[0][number]>) => ({
    artisan_id: "a1",
    artisan_name: "Plomberie Exemple",
    chantier_id: "c1",
    status: "en_cours" as ChantierStatus,
    created_at: "2026-11-01T10:00:00Z",
    ...patch,
  });
  it("un artisan par carte, son chantier le plus récent, refusés et annulés écartés", () => {
    const list = clientArtisans([
      row({ chantier_id: "c1", created_at: "2026-10-01T10:00:00Z", status: "cloture" }),
      row({ chantier_id: "c2", created_at: "2026-11-01T10:00:00Z" }),
      row({ artisan_id: "a2", chantier_id: "c3", status: "devis_refuse" }),
      row({ artisan_id: "a3", chantier_id: "c4", status: "annule" }),
    ]);
    expect(list.map((a) => [a.artisan_id, a.chantier_id, a.count])).toEqual([["a1", "c2", 2]]);
  });
  it("le plus récent en premier", () => {
    const list = clientArtisans([
      row({ artisan_id: "a1", created_at: "2026-10-01T10:00:00Z" }),
      row({ artisan_id: "a2", chantier_id: "c2", created_at: "2026-11-01T10:00:00Z" }),
    ]);
    expect(list.map((a) => a.artisan_id)).toEqual(["a2", "a1"]);
  });
});

describe("clientHeroMood (lot 97)", () => {
  const base = { chantiers: 1, requests: 0, urgentAwaiting: 0, todoKinds: [] as const };
  it("nouveau particulier : accueil", () => {
    expect(clientHeroMood({ ...base, chantiers: 0 })).toBe("accueil");
  });
  it("une demande seule suffit à quitter l'accueil", () => {
    expect(clientHeroMood({ ...base, chantiers: 0, requests: 1 })).toBe("en_cours");
  });
  it("demande urgente en attente : urgent, avant tout le reste", () => {
    expect(clientHeroMood({ ...base, urgentAwaiting: 1, todoKinds: ["donner_avis"] })).toBe(
      "urgent",
    );
  });
  it("il ne reste qu'à noter l'artisan : terminé", () => {
    expect(clientHeroMood({ ...base, todoKinds: ["donner_avis"] })).toBe("termine");
  });
  it("une autre chose à faire passe avant l'avis : en cours", () => {
    expect(clientHeroMood({ ...base, todoKinds: ["signer_devis", "donner_avis"] })).toBe(
      "en_cours",
    );
  });
});
