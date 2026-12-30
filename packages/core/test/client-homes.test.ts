import { describe, expect, it } from "vitest";
import {
  findHomes,
  homeActivity,
  homeFilters,
  homeName,
  homePlaceLine,
  sortHomes,
  type ClientHome,
  type HomeJob,
} from "../src/client-homes";

const home = (over: Partial<ClientHome>): ClientHome => ({
  usage: "location",
  nom: null,
  adresse: null,
  code_postal: null,
  ville_nom: null,
  ...over,
});
const job = (over: Partial<HomeJob>): HomeJob => ({
  projectId: "p1",
  chantierStatus: null,
  quoteStatus: null,
  requestStatus: "envoyee",
  ...over,
});

describe("nom et adresse d'un bien", () => {
  it("le nom donné, sinon « Chez moi », la rue ou l'usage", () => {
    expect(homeName(home({ nom: "  Studio du port " }))).toBe("Studio du port");
    expect(homeName(home({ usage: "principale", adresse: "1 rue Exemple" }))).toBe("Chez moi");
    expect(homeName(home({ adresse: "1 rue Exemple" }))).toBe("1 rue Exemple");
    expect(homeName(home({ usage: "secondaire" }))).toBe("Résidence secondaire");
    expect(homeName(home({ usage: "inconnu" }))).toBe("Bien sans nom");
  });
  it("la rue n'est pas répétée quand elle sert de nom", () => {
    const h = { adresse: "1 rue Exemple", ville_nom: "Nice", code_postal: "06000" };
    expect(homePlaceLine(home({ ...h, nom: "Studio" }))).toBe("1 rue Exemple, Nice");
    expect(homePlaceLine(home(h))).toBe("Nice");
    expect(homePlaceLine(home({ code_postal: "06000" }))).toBe("06000");
    expect(homePlaceLine(home({}))).toBeNull();
  });
});

describe("filtres, recherche et ordre", () => {
  const homes = [
    home({ usage: "client", nom: "Client Dupré", ville_nom: "Vence" }),
    home({ usage: "principale", adresse: "24 avenue Exemple", ville_nom: "Nice" }),
    home({ usage: "secondaire" }),
    home({ usage: "location", nom: "Studio", ville_nom: "Nice" }),
  ];
  it("seulement les filtres qui servent", () => {
    expect(homeFilters(homes)).toEqual([
      { key: "tous", count: 4 },
      { key: "moi", count: 2 },
      { key: "location", count: 1 },
      { key: "client", count: 1 },
    ]);
    expect(homeFilters(homes.slice(3).concat(homes.slice(3)))).toEqual([{ key: "tous", count: 2 }]);
  });
  it("tous les mots, sans accents ni majuscules, dans le filtre choisi", () => {
    expect(findHomes(homes, "tous", "dupre VENCE")).toEqual([homes[0]]);
    expect(findHomes(homes, "tous", "nice")).toEqual([homes[1], homes[3]]);
    expect(findHomes(homes, "location", "nice")).toEqual([homes[3]]);
    expect(findHomes(homes, "tous", "  ")).toHaveLength(4);
  });
  it("chez soi d'abord, puis du plus récent au plus ancien", () => {
    const at = (created_at: string, over: Partial<ClientHome>) => ({ ...home(over), created_at });
    const list = [
      at("2027-01-01", { nom: "Ancien" }),
      at("2027-01-03", { nom: "Récent" }),
      at("2027-01-02", { usage: "secondaire" }),
      at("2026-01-01", { usage: "principale" }),
    ];
    expect(sortHomes(list).map(homeName)).toEqual([
      "Chez moi",
      "Résidence secondaire",
      "Récent",
      "Ancien",
    ]);
  });
});

describe("ce qui se passe dans un bien", () => {
  it("rien, ou seulement des demandes refusées", () => {
    expect(homeActivity([])).toBeNull();
    expect(
      homeActivity([job({ requestStatus: "refusee" }), job({ chantierStatus: "annule" })]),
    ).toBeNull();
  });
  it("le devis à signer passe avant le chantier en cours", () => {
    const quote = job({ chantierStatus: "devis_envoye", quoteStatus: "envoye" });
    const work = job({ projectId: "p2", chantierStatus: "en_cours", quoteStatus: "signe" });
    expect(homeActivity([work, quote])?.label).toBe("1 devis à signer");
    expect(homeActivity([quote, quote, quote])?.label).toBe("3 devis reçus");
    expect(homeActivity([work, work])?.label).toBe("2 chantiers en cours");
  });
  it("une demande envoyée à trois artisans compte une fois", () => {
    expect(homeActivity([job({}), job({}), job({ chantierStatus: "rdv_planifie" })])).toEqual({
      kind: "demande",
      label: "1 demande en cours",
    });
  });
  it("chantiers terminés en dernier", () => {
    expect(homeActivity([job({ chantierStatus: "cloture" })])?.label).toBe("1 chantier terminé");
  });
});
