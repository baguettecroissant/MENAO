import { describe, expect, it } from "vitest";
import {
  lambert93ToWgs84,
  SIRENE_SEARCH_RESULTS,
  sireneSearchQuery,
  sireneSearchResults,
  sireneSearchUrl,
} from "../src/sirene-search";

// Entreprises et personnes fictives.
const etab = (name: string | null, over: Record<string, unknown> = {}, ul = {}, adr = {}) => ({
  siren: "123456789",
  siret: "12345678900012",
  uniteLegale: {
    etatAdministratifUniteLegale: "A",
    denominationUniteLegale: name,
    categorieJuridiqueUniteLegale: "5499",
    activitePrincipaleUniteLegale: "43.22A",
    dateCreationUniteLegale: "2014-03-01",
    ...ul,
  },
  adresseEtablissement: {
    numeroVoieEtablissement: "12",
    indiceRepetitionEtablissement: null,
    typeVoieEtablissement: "AVENUE",
    libelleVoieEtablissement: "DES OLIVIERS",
    codePostalEtablissement: "06100",
    libelleCommuneEtablissement: "NICE",
    codeCommuneEtablissement: "06088",
    coordonneeLambertAbscisseEtablissement: "1043000.5",
    coordonneeLambertOrdonneeEtablissement: "6298000.2",
    ...adr,
  },
  periodesEtablissement: [
    { dateFin: "2016-01-01", etatAdministratifEtablissement: "F" },
    { dateFin: null, etatAdministratifEtablissement: "A" },
  ],
  ...over,
});
const read = (list: unknown[], query = "plomberie") =>
  sireneSearchResults({ etablissements: list }, query);

describe("requête à l'INSEE", () => {
  it("un mot : cherché dans les noms, sièges en activité seulement", () => {
    expect(sireneSearchQuery("mat")).toBe(
      "(raisonSociale:MAT OR raisonSociale:MAT* OR nomUniteLegale:MAT* OR " +
        "nomUsageUniteLegale:MAT* OR prenomUsuelUniteLegale:MAT*) AND " +
        "etablissementSiege:true AND etatAdministratifUniteLegale:A",
    );
  });

  it("à partir du deuxième mot, la ville ou le code postal conviennent aussi", () => {
    expect(sireneSearchQuery("plomberie nice")).toContain("libelleCommuneEtablissement:NICE*");
    expect(sireneSearchQuery("plomberie nice")).not.toContain(
      "libelleCommuneEtablissement:PLOMBERIE*",
    );
    expect(sireneSearchQuery("plomberie 06000")).toContain("codePostalEtablissement:06000");
  });

  it("ignore accents, liaisons et formes juridiques", () => {
    const q = sireneSearchQuery("SARL Les Façades de l'Été") ?? "";
    expect(q).toContain("raisonSociale:FACADES");
    expect(q).toContain("raisonSociale:ETE");
    expect(q).not.toMatch(/:(SARL|LES|DE|L)\b/);
    // Un nom fait seulement de ces mots reste cherché tel quel.
    expect(sireneSearchQuery("Les Etablissements")).toContain("raisonSociale:LES");
  });

  it("SIREN ou SIRET complet : le siège, même fermé", () => {
    const expected = "siren:123456789 AND etablissementSiege:true";
    expect(sireneSearchQuery("123 456 789")).toBe(expected);
    expect(sireneSearchQuery("123 456 789 00012")).toBe(expected);
  });

  it("aucun opérateur ne passe dans la recherche", () => {
    const q = sireneSearchQuery('mat) OR siren:* "x"~2 -periode(a:b') ?? "";
    for (const value of q.matchAll(/:([^\s()]+)/g))
      expect(value[1]).toMatch(/^([A-Z0-9]+\*?|true)$/);
  });

  it("rien à chercher : trop court, trop long ou sans lettre", () => {
    expect(sireneSearchQuery("ab")).toBeNull();
    expect(sireneSearchQuery(" ?!* ")).toBeNull();
    expect(sireneSearchQuery("a".repeat(121))).toBeNull();
    expect(sireneSearchUrl("https://insee.test/3.11/", "?")).toBeNull();
  });

  it("adresse complète, encodée", () => {
    const url = new URL(sireneSearchUrl("https://insee.test/3.11/", "mat nice") ?? "");
    expect(url.pathname).toBe("/3.11/siret");
    expect(url.searchParams.get("nombre")).toBe("20");
    expect(url.searchParams.get("q")).toBe(sireneSearchQuery("mat nice"));
  });
});

describe("réponse de l'INSEE au format de l'annuaire", () => {
  it("société : nom, siège, état de la période en cours et coordonnées", () => {
    const [company] = read([etab("PLOMBERIE DES OLIVIERS")]);
    expect(company).toMatchObject({
      siren: "123456789",
      nom_raison_sociale: "PLOMBERIE DES OLIVIERS",
      nature_juridique: "5499",
      etat_administratif: "A",
      activite_principale: "43.22A",
      date_creation: "2014-03-01",
      siege: {
        siret: "12345678900012",
        etat_administratif: "A",
        adresse: "12 AVENUE DES OLIVIERS 06100 NICE",
        code_postal: "06100",
        libelle_commune: "NICE",
        commune: "06088",
      },
      dirigeants: [],
    });
    expect(company?.siege.latitude).toBeCloseTo(43.7, 1);
    expect(company?.siege.longitude).toBeCloseTo(7.26, 1);
  });

  it("entrepreneur individuel : son nom, et lui comme dirigeant", () => {
    const person = {
      categorieJuridiqueUniteLegale: "1000",
      nomUniteLegale: "EXEMPLE",
      prenomUsuelUniteLegale: "DOMINIQUE",
    };
    const [company] = read([etab(null, {}, person)]);
    expect(company).toMatchObject({
      nom_raison_sociale: null,
      nom_complet: "DOMINIQUE EXEMPLE",
      dirigeants: [
        {
          type_dirigeant: "personne physique",
          nom: "EXEMPLE",
          prenoms: "DOMINIQUE",
          qualite: null,
        },
      ],
    });
  });

  it("entreprise non diffusible ou illisible : absente de la liste", () => {
    const hidden = { denominationUniteLegale: "[ND]", nomUniteLegale: "[ND]" };
    expect(read([etab(null, {}, hidden), { siret: "1" }, null, "x"])).toEqual([]);
    for (const body of [null, [], {}, { etablissements: "non" }]) {
      expect(sireneSearchResults(body, "mat")).toEqual([]);
    }
  });

  it("adresse masquée ou outre-mer : pas de coordonnées inventées", () => {
    const masked = {
      coordonneeLambertAbscisseEtablissement: "[ND]",
      coordonneeLambertOrdonneeEtablissement: "[ND]",
    };
    expect(read([etab("A", {}, {}, masked)])[0]?.siege.latitude).toBeNull();
    const overseas = { codePostalEtablissement: "97100" };
    expect(read([etab("A", {}, {}, overseas)])[0]?.siege.longitude).toBeNull();
  });

  it("les noms les plus proches d'abord, 5 au plus", () => {
    const list = [
      "MATERIAUX DU SUD",
      "SARL ALPHA MAT",
      "MAT",
      "MATHIEU ET FILS",
      "MAT BAT",
      "B",
      "C",
    ];
    const names = read(
      list.map((name) => etab(name)),
      "mat",
    ).map((c) => c.nom_raison_sociale);
    expect(names).toHaveLength(SIRENE_SEARCH_RESULTS);
    expect(names.slice(0, 3)).toEqual(["MAT", "MAT BAT", "MATERIAUX DU SUD"]);
  });
});

describe("noms identiques", () => {
  it("le bâtiment avant les autres activités", () => {
    const estate = etab("MAT", {}, { activitePrincipaleUniteLegale: "68.20B" });
    const names = read([estate, etab("MAT")], "mat").map((c) => c.activite_principale);
    expect(names).toEqual(["43.22A", "68.20B"]);
  });
});

describe("entreprise fermée", () => {
  it("après toutes les autres, même si son nom est le plus proche", () => {
    const closed = { periodesEtablissement: [{ etatAdministratifEtablissement: "F" }] };
    const list = [etab("MATELEC", closed), etab("MATELEC SERVICES")];
    expect(read(list, "matelec").map((c) => c.siege.etat_administratif)).toEqual(["A", "F"]);
  });
});

describe("Lambert 93 → latitude et longitude", () => {
  it("point de référence de la projection et point de contrôle", () => {
    // Origine de la projection : 46,5° N, 3° E.
    const origin = lambert93ToWgs84(700_000, 6_600_000);
    expect(origin?.lat).toBeCloseTo(46.5, 5);
    expect(origin?.lon).toBeCloseTo(3, 5);
  });

  it("hors de la métropole : rien", () => {
    expect(lambert93ToWgs84(0, 0)).toBeNull();
    expect(lambert93ToWgs84(NaN, 6_600_000)).toBeNull();
  });
});
