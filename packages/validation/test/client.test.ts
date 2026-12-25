import { describe, expect, it } from "vitest";
import {
  clientChantierSchema,
  clientFormSchema,
  clientRpcPayload,
  linkSignatureConsentsSchema,
  matchClients,
  parseArtisanChantierDetail,
  parseCarnetClients,
  quoteRemindersSchema,
} from "../src";

const row = {
  client_id: "c",
  origin: "client",
  kind: "particulier",
  display_name: "Hélène Exemple",
  first_name: "Hélène",
  last_name: "Exemple",
  company_name: null,
  siren: null,
  vat_number: null,
  email: null,
  phone: null,
  adresse: null,
  code_postal: null,
  ville_nom: null,
  notes: null,
  archived: false,
  chantiers: 2,
  signed_ttc_cents: 110000,
  last_chantier_id: null,
  last_activity_at: null,
};

describe("carnet de clients (F-285)", () => {
  it("particulier : nom ou prénom, e-mail en minuscules, téléphone normalisé", () => {
    const v = clientFormSchema.parse({
      kind: "particulier",
      firstName: " Hélène ",
      lastName: "",
      email: " Helene@Example.TEST ",
      phone: "06 12 34 56 78",
      codePostal: "06000",
    });
    expect(v).toMatchObject({ firstName: "Hélène", lastName: null, email: "helene@example.test" });
    expect(v.phone).toBe("+33612345678");
    expect(clientFormSchema.safeParse({ kind: "particulier" }).success).toBe(false);
  });

  it("pro : entreprise et SIREN obligatoires, SIREN à 9 chiffres, TVA nettoyée", () => {
    expect(clientFormSchema.safeParse({ kind: "pro", siren: "123456789" }).success).toBe(false);
    const sansSiren = clientFormSchema.safeParse({ kind: "pro", companyName: "SCI" });
    expect(sansSiren.success).toBe(false);
    expect(sansSiren.error?.issues[0]?.path).toEqual(["siren"]);
    expect(
      clientFormSchema.safeParse({ kind: "pro", companyName: "SCI", siren: "1234" }).success,
    ).toBe(false);
    const v = clientFormSchema.parse({
      kind: "pro",
      companyName: "SCI Les Oliviers",
      siren: "123 456 789",
      vatNumber: "fr 00 123456789",
    });
    expect(clientRpcPayload(v)).toMatchObject({
      kind: "pro",
      company_name: "SCI Les Oliviers",
      siren: "123456789",
      vat_number: "FR00123456789",
    });
  });

  it("un particulier n'envoie pas de champs d'entreprise", () => {
    const v = clientFormSchema.parse({ kind: "particulier", lastName: "X", companyName: "Y" });
    expect(clientRpcPayload(v).company_name).toBeNull();
  });

  it("e-mail et code postal contrôlés", () => {
    expect(
      clientFormSchema.safeParse({ kind: "particulier", lastName: "X", email: "x" }).success,
    ).toBe(false);
    expect(
      clientFormSchema.safeParse({ kind: "particulier", lastName: "X", codePostal: "600" }).success,
    ).toBe(false);
  });

  it("lignes du carnet lues et contrôlées", () => {
    expect(parseCarnetClients([row, { client_id: 1 }])).toHaveLength(1);
    expect(parseCarnetClients(null)).toEqual([]);
  });

  it("recherche : sans accents ni majuscules, au téléphone comme on le dicte (F-377)", () => {
    const clients = parseCarnetClients([
      { ...row, client_id: "helene", phone: "+33612345678", ville_nom: "Nice" },
      { ...row, client_id: "sci", kind: "pro", display_name: "SCI Les Oliviers" },
      { ...row, client_id: "range", display_name: "Hélène Rangée", archived: true },
    ]);
    const found = (query: string, options?: { archived?: boolean }) =>
      matchClients(clients, query, options).map((c) => c.client_id);
    expect(found("")).toEqual(["helene", "sci"]);
    expect(found(" HELENE ")).toEqual(["helene"]);
    expect(found("helene", { archived: true })).toEqual(["helene", "range"]);
    expect(found("oliviers")).toEqual(["sci"]);
    expect(found("nice")).toEqual(["helene"]);
    expect(found("06 12 34")).toEqual(["helene"]);
    expect(found("+33 6 12")).toEqual(["helene"]);
    expect(found("06 99")).toEqual([]);
    // « 33 » n'est l'indicatif que d'un numéro entier : ailleurs, ce sont les chiffres cherchés.
    const other = parseCarnetClients([{ ...row, client_id: "marc", phone: "06 11 22 33 44" }]);
    for (const query of ["33 44", "22 33 44", "+33 6 11 22 33 44", "0033 6 11", "33611223344"])
      expect(matchClients(other, query), query).toHaveLength(1);
    expect(matchClients(other, "33 55")).toHaveLength(0);
  });

  it("nouveau chantier : titre obligatoire", () => {
    expect(clientChantierSchema.safeParse({ title: "  " }).success).toBe(false);
    expect(clientChantierSchema.parse({ title: " Séjour " }).title).toBe("Séjour");
  });

  it("signature par lien : sans les conditions de MENAO", () => {
    expect(
      linkSignatureConsentsSchema.safeParse({
        document: true,
        cgu_prestataire: true,
        echeancier: true,
      }).success,
    ).toBe(true);
    expect(
      linkSignatureConsentsSchema.safeParse({ document: true, echeancier: true }).success,
    ).toBe(false);
  });

  it("relances : 0 à 30 jours", () => {
    expect(quoteRemindersSchema.safeParse({ days: "31", beforeEnd: true }).success).toBe(false);
    expect(quoteRemindersSchema.parse({ days: "0", beforeEnd: false, message: " " })).toEqual({
      days: 0,
      beforeEnd: false,
      message: null,
    });
  });

  it("fiche d'un chantier ancien format : origine MENAO par défaut", () => {
    const base = {
      id: "r",
      status: "acceptee",
      created_at: "x",
      expires_at: "x",
      refusal_reason: null,
      callback_mode: "des_que_possible",
      callback_from: null,
      callback_to: null,
      message: null,
      description: "",
      summary: null,
      trade: null,
      lieu_type: null,
      surface: null,
      rooms: [],
      work_types: [],
      urgence: false,
      date_mode: "inconnue",
      date_souhaitee: null,
      ville_nom: null,
      code_postal: null,
      adresse: null,
      lat: null,
      lon: null,
      photos: [],
      client: { first_name: null, last_name: null, phone: null, email: null },
      chantier_id: "c",
      chantier: {
        id: "c",
        status: "rdv_planifie",
        title: "T",
        created_at: "x",
        start_at: null,
        cancelled_at: null,
      },
      appointment: null,
    };
    expect(parseArtisanChantierDetail(base)).toMatchObject({
      origin: "menao",
      carnet: null,
      liens: null,
    });
    expect(
      parseArtisanChantierDetail({
        ...base,
        origin: "client",
        carnet: {
          client_id: "k",
          kind: "pro",
          display_name: "SCI",
          company_name: "SCI",
          siren: null,
        },
        liens: { quote_id: "q", opened_at: "x", last_opened_at: "x", open_count: 3 },
      }),
    ).toMatchObject({ origin: "client", liens: { open_count: 3 } });
  });
});
