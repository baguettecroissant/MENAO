import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  EXPENSE_INBOUND_DEFAULT_DOMAIN,
  EXPENSE_INBOUND_MAX_BYTES,
  EXPENSE_INBOUND_MAX_PIECES,
  EXPENSE_INBOUND_SIGNATURE_MAX_BYTES,
  EXPENSE_INBOUND_SUFFIX_ALPHABET,
  EXPENSE_INBOUND_SUFFIX_LENGTH,
  expenseInboundAddress,
  expenseInboundLocalPart,
  expenseInboundRecipients,
  expenseInboundSlug,
  isExpenseInboundLocalPart,
  parseExpenseInboundRecipient,
  sortExpenseInboundAttachments,
  verifySvixSignature,
} from "../src/expense-inbound";
import { MAX_UPLOAD_BYTES } from "../src/files";

describe("adresse de réception des factures (F-304, ADR 0497)", () => {
  it("slug lisible du nom de l'entreprise : sans accents, minuscules, tirets", () => {
    expect(expenseInboundSlug("LB Plâtrerie")).toBe("lb-platrerie");
    expect(expenseInboundSlug("  Électricité & Fils (06)  ")).toBe("electricite-fils-06");
    expect(expenseInboundSlug("Œuvres d'Art Rénovation")).toBe("oeuvres-d-art-renovation");
    expect(expenseInboundSlug("A.B.C. Maçonnerie")).toBe("a-b-c-maconnerie");
  });

  it("slug coupé à 24 caractères, sans tiret au bout ; nom vide ou illisible : « factures »", () => {
    const slug = expenseInboundSlug("Entreprise générale du bâtiment des Alpes-Maritimes");
    expect(slug).toBe("entreprise-generale-du-b");
    expect(expenseInboundSlug("Plomberie chauffage sud - est")).toBe("plomberie-chauffage-sud");
    expect(expenseInboundSlug("")).toBe("factures");
    expect(expenseInboundSlug(null)).toBe("factures");
    expect(expenseInboundSlug("—— !!")).toBe("factures");
    expect(expenseInboundSlug("日本")).toBe("factures");
  });

  it("partie locale : slug, point, suffixe de 8 caractères sans ambiguïté", () => {
    expect(EXPENSE_INBOUND_SUFFIX_LENGTH).toBeGreaterThanOrEqual(6);
    expect(EXPENSE_INBOUND_SUFFIX_ALPHABET).not.toMatch(/[ilo01]/);
    expect(expenseInboundLocalPart("LB Plâtrerie", "7k2f9xqm")).toBe("lb-platrerie.7k2f9xqm");
    expect(isExpenseInboundLocalPart("lb-platrerie.7k2f9xqm")).toBe(true);
    expect(isExpenseInboundLocalPart("factures.abcdefgh")).toBe(true);
    // Suffixe trop court, lettre ambiguë, majuscule, slug absent ou mal formé.
    expect(isExpenseInboundLocalPart("lb-platrerie.7k2f")).toBe(false);
    expect(isExpenseInboundLocalPart("lb-platrerie.7k2f9xql")).toBe(false);
    expect(isExpenseInboundLocalPart("LB-platrerie.7k2f9xqm")).toBe(false);
    expect(isExpenseInboundLocalPart(".7k2f9xqm")).toBe(false);
    expect(isExpenseInboundLocalPart("lb--platrerie.7k2f9xqm")).toBe(false);
    expect(isExpenseInboundLocalPart("-lb.7k2f9xqm")).toBe(false);
    expect(isExpenseInboundLocalPart("lb-platrerie")).toBe(false);
  });

  it("adresse complète sur le domaine de réception", () => {
    expect(EXPENSE_INBOUND_DEFAULT_DOMAIN).toBe("factures.menao.fr");
    expect(expenseInboundAddress("lb-platrerie.7k2f9xqm")).toBe(
      "lb-platrerie.7k2f9xqm@factures.menao.fr",
    );
    expect(expenseInboundAddress("lb-platrerie.7k2f9xqm", " Factures.Exemple.TEST ")).toBe(
      "lb-platrerie.7k2f9xqm@factures.exemple.test",
    );
    expect(expenseInboundAddress("lb-platrerie.7k2f9xqm", "")).toBe(
      "lb-platrerie.7k2f9xqm@factures.menao.fr",
    );
  });

  it("destinataire : insensible à la casse, nom affiché et chevrons acceptés", () => {
    const domain = "factures.menao.fr";
    expect(parseExpenseInboundRecipient("lb-platrerie.7k2f9xqm@factures.menao.fr", domain)).toBe(
      "lb-platrerie.7k2f9xqm",
    );
    expect(parseExpenseInboundRecipient(" LB-Platrerie.7K2F9XQM@Factures.MENAO.fr ", domain)).toBe(
      "lb-platrerie.7k2f9xqm",
    );
    expect(
      parseExpenseInboundRecipient(
        '"Factures LB" <lb-platrerie.7k2f9xqm@factures.menao.fr>',
        domain,
      ),
    ).toBe("lb-platrerie.7k2f9xqm");
  });

  it("destinataire d'un autre domaine, mal formé ou sans suffixe : écarté", () => {
    const domain = "factures.menao.fr";
    for (const value of [
      "lb-platrerie.7k2f9xqm@menao.fr",
      "lb-platrerie.7k2f9xqm@factures.menao.fr.exemple.test",
      "lb-platrerie.7k2f9xqm@factures.menao.fr@exemple.test",
      "contact@factures.menao.fr",
      "lb-platrerie.7k2f@factures.menao.fr",
      "@factures.menao.fr",
      "factures.menao.fr",
      "",
      null,
      42,
    ]) {
      expect(parseExpenseInboundRecipient(value, domain)).toBeNull();
    }
  });

  it("destinataires d'un message : « to » et « received_for », sans doublon, trois au plus", () => {
    expect(
      expenseInboundRecipients(
        {
          to: ["Compta <compta@exemple.test>", "LB-platrerie.7k2f9xqm@factures.menao.fr"],
          received_for: ["lb-platrerie.7k2f9xqm@factures.menao.fr"],
        },
        "factures.menao.fr",
      ),
    ).toEqual(["lb-platrerie.7k2f9xqm"]);
    expect(
      expenseInboundRecipients(
        {
          to: "pas un tableau",
          received_for: [
            "aaa.aaaaaaaa",
            "b.bbbbbbbb",
            "c.cccccccc",
            "d.dddddddd",
            "e.eeeeeeee",
          ].map((local) => `${local}@factures.menao.fr`),
        },
        "factures.menao.fr",
      ),
    ).toEqual(["aaa.aaaaaaaa", "b.bbbbbbbb", "c.cccccccc"]);
    expect(expenseInboundRecipients({}, "factures.menao.fr")).toEqual([]);
  });
});

describe("pièces jointes d'un message reçu (F-304, ADR 0497)", () => {
  const file = (
    id: string,
    over: Partial<{
      size: unknown;
      content_type: unknown;
      content_disposition: unknown;
      content_id: unknown;
      download_url: unknown;
    }> = {},
  ) => ({
    id,
    filename: "piece.pdf",
    size: 120_000,
    content_type: "application/pdf",
    content_disposition: "attachment",
    content_id: null,
    download_url: `https://fichiers.exemple.test/${id}`,
    ...over,
  });

  it("mêmes plafonds que le dépôt groupé : 20 pièces, 10 Mo chacune", () => {
    expect(EXPENSE_INBOUND_MAX_PIECES).toBe(20);
    expect(EXPENSE_INBOUND_MAX_BYTES).toBe(MAX_UPLOAD_BYTES);
  });

  it("garde les pièces, dans l'ordre", () => {
    const sorted = sortExpenseInboundAttachments([file("a"), file("b", { size: 4_000_000 })]);
    expect(sorted.kept.map((piece) => piece.id)).toEqual(["a", "b"]);
    expect(sorted.kept[0]).toEqual({ id: "a", downloadUrl: "https://fichiers.exemple.test/a" });
    expect(sorted).toMatchObject({ tooMany: 0, tooHeavy: 0 });
  });

  it("image de signature ignorée sans rien dire : image « inline » avec identifiant, moins de 50 Ko", () => {
    const logo = { content_type: "image/png", content_disposition: "inline", content_id: "<logo>" };
    const sorted = sortExpenseInboundAttachments([
      file("logo", { ...logo, size: EXPENSE_INBOUND_SIGNATURE_MAX_BYTES - 1 }),
      // Photo prise au téléphone, insérée dans le message : gardée.
      file("photo", { ...logo, content_type: "image/jpeg", size: 2_400_000 }),
      // PDF affiché dans le message (Mail d'Apple) : gardé, même petit.
      file("pdf", { content_disposition: "inline", content_id: "<pdf>", size: 9_000 }),
      // Petite image jointe comme pièce : gardée.
      file("ticket", { content_type: "image/png", size: 30_000 }),
    ]);
    expect(sorted.kept.map((piece) => piece.id)).toEqual(["photo", "pdf", "ticket"]);
    expect(sorted).toMatchObject({ tooMany: 0, tooHeavy: 0 });
  });

  it("au-delà de 20 pièces : le reste est refusé", () => {
    const list = Array.from({ length: 23 }, (_, index) => file(`p${index}`));
    const sorted = sortExpenseInboundAttachments(list);
    expect(sorted.kept).toHaveLength(20);
    expect(sorted.kept.at(-1)?.id).toBe("p19");
    expect(sorted.tooMany).toBe(3);
  });

  it("plus de 10 Mo : refusée sans être téléchargée ; taille inconnue : vérifiée au téléchargement", () => {
    const sorted = sortExpenseInboundAttachments([
      file("lourde", { size: EXPENSE_INBOUND_MAX_BYTES + 1 }),
      file("limite", { size: EXPENSE_INBOUND_MAX_BYTES }),
      file("inconnue", { size: undefined }),
    ]);
    expect(sorted.kept.map((piece) => piece.id)).toEqual(["limite", "inconnue"]);
    expect(sorted.tooHeavy).toBe(1);
  });

  it("entrée inattendue : sans identifiant ou sans lien sûr, écartée", () => {
    const sorted = sortExpenseInboundAttachments([
      null,
      "texte",
      file(""),
      file("http", { download_url: "http://fichiers.exemple.test/x" }),
      file("sans-lien", { download_url: null }),
      file("ok"),
    ]);
    expect(sorted.kept.map((piece) => piece.id)).toEqual(["ok"]);
    expect(sortExpenseInboundAttachments("rien").kept).toEqual([]);
  });
});

describe("signature Svix du webhook Resend (F-304, CLAUDE.md règle 9)", () => {
  // Vecteur calculé à part (Python, hmac + hashlib) : clé de 32 octets, schéma Svix
  // « <id>.<horodatage>.<corps brut> », HMAC-SHA256, base64.
  const secret = "whsec_Y2xlLWRlLXRlc3QtbWVuYW8tMDQ5Ny1mYWN0dXJlcyE=";
  const body =
    '{"type":"email.received","created_at":"2027-01-12T08:00:00.000Z","data":{"email_id":"11111111-1111-4111-8111-111111111111"}}';
  const id = "msg_test0497";
  const timestamp = "1799740800";
  const signature = "v1,R09pG7ynuUqT1wJUHlYyQxjTWetbqt8Eji8uIzHY6Ys=";
  const now = 1_799_740_800;
  const headers = (over: Partial<{ id: string; timestamp: string; signature: string }> = {}) => ({
    id,
    timestamp,
    signature,
    ...over,
  });

  it("vecteur connu accepté", async () => {
    expect(await verifySvixSignature(body, headers(), secret, now)).toBe(true);
  });

  it("même résultat qu'un calcul indépendant (node:crypto)", async () => {
    const key = Buffer.from(secret.slice("whsec_".length), "base64");
    const sign = (content: string) => createHmac("sha256", key).update(content).digest("base64");
    expect(`v1,${sign(`${id}.${timestamp}.${body}`)}`).toBe(signature);
    const other = '{"type":"email.received","data":{}}';
    expect(
      await verifySvixSignature(
        other,
        headers({ id: "msg_autre", signature: `v1,${sign(`msg_autre.${timestamp}.${other}`)}` }),
        secret,
        now,
      ),
    ).toBe(true);
  });

  it("plusieurs signatures séparées par des espaces : une seule valide suffit", async () => {
    const rotated = `v1,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= v1a,ignoree ${signature}`;
    expect(await verifySvixSignature(body, headers({ signature: rotated }), secret, now)).toBe(
      true,
    );
  });

  it("corps, identifiant, horodatage ou secret modifiés : refusée", async () => {
    expect(await verifySvixSignature(`${body} `, headers(), secret, now)).toBe(false);
    expect(await verifySvixSignature(body, headers({ id: "msg_autre" }), secret, now)).toBe(false);
    expect(
      await verifySvixSignature(body, headers({ timestamp: "1799740801" }), secret, now + 1),
    ).toBe(false);
    expect(
      await verifySvixSignature(
        body,
        headers(),
        "whsec_YXV0cmUtY2xlLWRlLXRlc3QtbWVuYW8tMDQ5Ny0hISE=",
        now,
      ),
    ).toBe(false);
  });

  it("horodatage à plus de cinq minutes, avant comme après : refusée", async () => {
    expect(await verifySvixSignature(body, headers(), secret, now + 300)).toBe(true);
    expect(await verifySvixSignature(body, headers(), secret, now + 301)).toBe(false);
    expect(await verifySvixSignature(body, headers(), secret, now - 300)).toBe(true);
    expect(await verifySvixSignature(body, headers(), secret, now - 301)).toBe(false);
  });

  it("en-tête absent ou mal formé, secret manquant ou illisible : refusée", async () => {
    expect(await verifySvixSignature(body, headers({ signature: "" }), secret, now)).toBe(false);
    expect(
      await verifySvixSignature(body, headers({ signature: signature.slice(3) }), secret, now),
    ).toBe(false);
    expect(
      await verifySvixSignature(body, headers({ signature: "v1,pas du base64" }), secret, now),
    ).toBe(false);
    expect(await verifySvixSignature(body, headers({ timestamp: "hier" }), secret, now)).toBe(
      false,
    );
    expect(await verifySvixSignature(body, { id: null, timestamp, signature }, secret, now)).toBe(
      false,
    );
    expect(await verifySvixSignature(body, headers(), "", now)).toBe(false);
    expect(await verifySvixSignature(body, headers(), "whsec_", now)).toBe(false);
    expect(await verifySvixSignature(body, headers(), "whsec_???", now)).toBe(false);
  });
});
