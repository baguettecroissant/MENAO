import { describe, expect, it } from "vitest";
import {
  buildClients,
  clientIdByName,
  clientRoleOfHeader,
  findClient,
  gridKind,
  importExtension,
  isHiddenEntry,
  isOldQuote,
  type KnownClient,
  looksLikeCompany,
  parseImportEmail,
  parseImportPhone,
  parseImportPostalCode,
  planClients,
  priceListKind,
  recognizeClientColumns,
  splitImportedName,
} from "../src/data-import";
import { recognizeColumns } from "../src/library-import";

const SHEET = [
  ["Raison sociale / Nom", "Tél. 1", "Mail", "Adresse fact.", "CP", "Commune", "Code compta"],
  [
    "ROUSSEL Lucie",
    "06 39 98 21 40",
    "lucie@exemple.fr",
    "8 rue des Lilas",
    "06200",
    "Nice",
    "411ROUS",
  ],
  [
    "SCI Les Tilleuls",
    "0465710812",
    "gestion@exemple.fr",
    "41 avenue du Port",
    6600,
    "Antibes",
    "411TILL",
  ],
  ["M. Ferrand", "06 39 98 4", null, null, null, "Vence", null],
  [null, "06 39 98 55 18", null, null, null, null, null],
  ["Copropriété Le Mistral", null, "syndic@mistral", null, null, null, null],
  [null, null, null, null, null, null, null],
  ["Total : 5", null, null, null, null, null, null],
];

describe("fichiers déposés", () => {
  it("reconnaît le type par l'extension, et ignore les fichiers cachés d'une archive", () => {
    expect(importExtension("Clients.XLSX")).toBe("xlsx");
    expect(importExtension("photo.JPEG")).toBe("jpg");
    expect(importExtension("export.txt")).toBe("csv");
    expect(importExtension("factures 2024.zip")).toBe("zip");
    expect(importExtension("ancien.xls")).toBeNull();
    expect(importExtension("sans extension")).toBeNull();
    expect(isHiddenEntry("__MACOSX/2024/._F-1.pdf")).toBe(true);
    expect(isHiddenEntry("2024/.DS_Store")).toBe(true);
    expect(isHiddenEntry("2024/")).toBe(true);
    expect(isHiddenEntry("2024/F-2024-001.pdf")).toBe(false);
  });

  it("range un tableau d'après ses titres", () => {
    const priced = (grid: (string | number | null)[][]) =>
      gridKind(grid, recognizeColumns(grid, "ouvrages").complete);
    expect(priced(SHEET)).toBe("clients");
    expect(
      priced([
        ["Désignation", "Unité", "PU HT"],
        ["Mitigeur", "u", 145],
      ]),
    ).toBe("prix");
    expect(
      priced([
        ["Barral Plomberie", null, null, null],
        ["Désignation", "Qté", "PU HT", "Total HT"],
        ["Chauffe-eau", 1, 640, 640],
      ]),
    ).toBe("devis");
    expect(
      priced([
        ["N° facture", "Client", "Échéance", "Total TTC"],
        ["F-1", "Roussel", "01/02/2026", 120],
      ]),
    ).toBe("liste");
    expect(priced([["bonjour"], ["rien"]])).toBeNull();
  });
});

describe("prix et vieux devis", () => {
  it("prix de vente ou prix d'achat", () => {
    expect(priceListKind(["Désignation", "Prix de vente HT"], "bibliotheque.csv")).toBe("ouvrages");
    expect(priceListKind(["Désignation", "Prix d'achat"], "articles.xlsx")).toBe("fournitures");
  });
  it("plus d'un an : plus en cours", () => {
    expect(isOldQuote("2026-01-01", "2027-01-02")).toBe(true);
    expect(isOldQuote("2026-01-02", "2027-01-02")).toBe(false);
    expect(isOldQuote(null, "2027-01-02")).toBe(false);
  });
});

describe("colonnes des clients", () => {
  it("lit les titres des autres logiciels", () => {
    const expected = {
      "Raison sociale / Nom": "nom",
      "Raison sociale": "societe",
      Société: "societe",
      "Nom du client": "nom",
      Prénom: "prenom",
      "Tél. 1": "tel",
      Portable: "tel",
      "Adresse e-mail": "mail",
      "Adresse fact.": "adresse",
      "Complément d'adresse": "adresse",
      "Code postal": "cp",
      Commune: "ville",
      "N° SIRET": "siren",
      Remarques: "note",
      "Code compta": null,
      "Client n°": null,
      "Adresse du chantier": null,
      "Ville de livraison": null,
    };
    for (const [title, role] of Object.entries(expected)) {
      expect(clientRoleOfHeader(title), title).toBe(role);
    }
  });

  it("reconnaît les colonnes du fichier, et par leur contenu celles sans titre", () => {
    expect(recognizeClientColumns(SHEET)).toEqual({
      headerRow: 0,
      roles: ["nom", "tel", "mail", "adresse", "cp", "ville", "non"],
    });
    expect(
      recognizeClientColumns([
        ["Nom", "Ville", "x", "y", "z"],
        ["Roussel", "Nice", "06200", "lucie@exemple.fr", "06 39 98 21 40"],
        ["Mercier", "Vence", "06140", "paul@exemple.fr", "639982140"],
      ]).roles,
    ).toEqual(["nom", "ville", "cp", "mail", "tel"]);
  });
});

describe("fiches", () => {
  it("téléphone : formats courants, zéro mangé par le tableur, numéro incomplet", () => {
    expect(parseImportPhone("06.39.98.21.40")).toBe("06 39 98 21 40");
    expect(parseImportPhone("+33 (0)6 39 98 21 40")).toBe("06 39 98 21 40");
    expect(parseImportPhone("33639982140")).toBe("06 39 98 21 40");
    expect(parseImportPhone("639982140")).toBe("06 39 98 21 40");
    expect(parseImportPhone("+377 98 98 98 98")).toBe("+377 98 98 98 98");
    expect(parseImportPhone("")).toBeNull();
    expect(parseImportPhone("06 39 98 4")).toBeUndefined();
    expect(parseImportPhone("voir fiche")).toBeUndefined();
  });

  it("e-mail et code postal", () => {
    expect(parseImportEmail(" Lucie@Exemple.FR ")).toBe("lucie@exemple.fr");
    expect(parseImportEmail("a@exemple.fr ; b@exemple.fr")).toBe("a@exemple.fr");
    expect(parseImportEmail("syndic@mistral")).toBeUndefined();
    expect(parseImportEmail("")).toBeNull();
    expect(parseImportPostalCode(6200)).toBe("06200");
    expect(parseImportPostalCode("06 200")).toBe("06200");
  });

  it("nom : la casse dit lequel est le nom, sinon rien n'est inversé", () => {
    expect(splitImportedName("ROUSSEL Lucie")).toEqual({ firstName: "Lucie", lastName: "Roussel" });
    expect(splitImportedName("Mme LE GOFF Anne-Marie")).toEqual({
      firstName: "Anne-Marie",
      lastName: "Le Goff",
    });
    expect(splitImportedName("M. et Mme Ferrand")).toEqual({
      firstName: null,
      lastName: "Ferrand",
    });
    expect(splitImportedName("Lucie Roussel")).toEqual({
      firstName: null,
      lastName: "Lucie Roussel",
    });
    expect(looksLikeCompany("SCI Les Tilleuls")).toBe(true);
    expect(looksLikeCompany("Copropriété Le Mistral")).toBe(true);
    expect(looksLikeCompany("Sacha Martin")).toBe(false);
  });

  it("prêtes, à compléter, et complétées sur place", () => {
    const { headerRow, roles } = recognizeClientColumns(SHEET);
    const { ready, toFix } = buildClients(SHEET, headerRow, roles);
    expect(ready.map((c) => [c.line, c.kind, c.companyName ?? c.lastName, c.phone])).toEqual([
      [2, "particulier", "Roussel", "06 39 98 21 40"],
      [3, "pro", "SCI Les Tilleuls", "04 65 71 08 12"],
    ]);
    expect(ready[1]?.codePostal).toBe("06600");
    expect(toFix.map((f) => [f.line, f.label, f.gap, f.value])).toEqual([
      [4, "M. Ferrand", "tel", "06 39 98 4"],
      [5, "06 39 98 55 18", "nom", ""],
      [6, "Copropriété Le Mistral", "mail", "syndic@mistral"],
    ]);
    const fixed = buildClients(SHEET, headerRow, roles, {
      "4": { tel: "06 39 98 42 17" },
      "5": { nom: "BRUN Hélène" },
      "6": { mail: "syndic@mistral.exemple" },
    });
    expect(fixed.toFix).toEqual([]);
    expect(fixed.ready.map((c) => c.lastName ?? c.companyName)).toEqual([
      "Roussel",
      "SCI Les Tilleuls",
      "Ferrand",
      "Brun",
      "Copropriété Le Mistral",
    ]);
  });

  it("un portable passe devant le fixe, et les deux lignes d'adresse se suivent", () => {
    const { ready } = buildClients(
      [
        ["Nom", "Téléphone", "Portable", "Adresse", "Complément"],
        ["Costa", "0493112233", "0639983061", "2 rue Basse", "Bât. B"],
      ],
      0,
      ["nom", "tel", "tel", "adresse", "adresse"],
    );
    expect(ready[0]).toMatchObject({ phone: "06 39 98 30 61", adresse: "2 rue Basse, Bât. B" });
  });
});

describe("déjà dans le carnet", () => {
  const person = (id: string, more: Partial<KnownClient>): KnownClient => ({
    id,
    firstName: null,
    lastName: null,
    companyName: null,
    email: null,
    phone: null,
    codePostal: null,
    ...more,
  });
  const carnet = [
    person("santini", { firstName: "Marc", lastName: "Santini", email: "marc@exemple.fr" }),
    person("mallet", { firstName: "Sonia", lastName: "Mallet", phone: "+33639981277" }),
    person("syndic", { companyName: "Copropriété Le Port", email: "syndic@exemple.fr" }),
    person("martin1", { lastName: "Martin", codePostal: "06000" }),
    person("martin2", { lastName: "Martin", codePostal: "06000" }),
  ];
  const seek = (more: Partial<KnownClient>) => findClient(person("", more), carnet);

  it("même e-mail, même téléphone, même nom ; jamais un homonyme", () => {
    expect(seek({ lastName: "Santini", email: "MARC@exemple.fr" })).toEqual({
      id: "santini",
      by: "mail",
    });
    expect(seek({ firstName: "Sonia", lastName: "Mallet", phone: "06 39 98 12 77" })).toEqual({
      id: "mallet",
      by: "tel",
    });
    expect(seek({ lastName: "SANTINI Marc" })).toEqual({ id: "santini", by: "nom" });
    expect(seek({ lastName: "Martin" })).toBeNull();
    expect(seek({ firstName: "Marc", lastName: "Santini", email: "autre@exemple.fr" })).toBeNull();
  });

  it("un syndic et ses copropriétés gardent chacun leur fiche", () => {
    expect(seek({ companyName: "Copropriété Le Mistral", email: "syndic@exemple.fr" })).toBeNull();
    expect(seek({ companyName: "Copropriété Le Port", email: "syndic@exemple.fr" })?.id).toBe(
      "syndic",
    );
  });

  it("une fiche répétée dans le fichier compte une fois et se complète", () => {
    const row = (line: number, more: object) => ({
      line,
      kind: "particulier" as const,
      firstName: "Lucie",
      lastName: "Roussel",
      companyName: null,
      siren: null,
      email: "lucie@exemple.fr",
      phone: null,
      adresse: null,
      codePostal: null,
      ville: null,
      notes: null,
      ...more,
    });
    const plan = planClients([row(2, {}), row(9, { phone: "06 39 98 21 40" })], carnet);
    expect(plan.repeated).toBe(1);
    expect(plan.fresh).toHaveLength(1);
    expect(plan.fresh[0]?.phone).toBe("06 39 98 21 40");
  });

  it("retrouve le client d'une ancienne facture par son nom", () => {
    expect(clientIdByName("M. Marc SANTINI", carnet)).toBe("santini");
    expect(clientIdByName("Copropriété Le Port", carnet)).toBe("syndic");
    expect(clientIdByName("Martin", carnet)).toBeNull();
    expect(clientIdByName(null, carnet)).toBeNull();
  });
});
