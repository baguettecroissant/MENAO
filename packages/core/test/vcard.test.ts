import { describe, expect, it } from "vitest";
import { buildVCard } from "../src";

const contact = {
  firstName: "Zoé",
  lastName: "Le Modèle",
  organization: "MENAO",
  title: "Agent commercial",
  phone: "+33639980001",
  email: "zoe@example.test",
  url: { href: "https://menao.fr/p/zoe/pro", label: "Inscription artisan" },
};

/** Lignes repliées remises bout à bout, comme le fait le téléphone. */
const unfold = (file: string) => file.replace(/\r\n /g, "").trimEnd().split("\r\n");

describe("contact à enregistrer (.vcf, F-445)", () => {
  it("nom, fonction, téléphone, e-mail et lien de suivi", () => {
    expect(unfold(buildVCard(contact))).toEqual([
      "BEGIN:VCARD",
      "VERSION:3.0",
      "N:Le Modèle;Zoé;;;",
      "FN:Zoé Le Modèle",
      "ORG:MENAO",
      "TITLE:Agent commercial",
      "TEL;TYPE=CELL,VOICE:+33639980001",
      "EMAIL;TYPE=INTERNET,WORK:zoe@example.test",
      "item1.URL:https://menao.fr/p/zoe/pro",
      "item1.X-ABLabel:Inscription artisan",
      "END:VCARD",
    ]);
  });

  it("sans téléphone, e-mail ni lien : lignes absentes", () => {
    const file = buildVCard({ ...contact, phone: null, email: null, url: null });
    expect(file).not.toMatch(/TEL|EMAIL|URL|PHOTO/);
  });

  it("caractères réservés échappés : un nom ne peut pas ajouter de ligne", () => {
    const file = buildVCard({ ...contact, lastName: "Exemple;Fils, et Cie\nTEL:0000" });
    expect(unfold(file)[2]).toBe("N:Exemple\\;Fils\\, et Cie\\nTEL:0000;Zoé;;;");
  });

  it("image repliée à 75 octets par ligne, fins de ligne CRLF", () => {
    const photoJpeg = "A".repeat(300);
    const file = buildVCard({ ...contact, photoJpeg });
    expect(file.split("\r\n").every((line) => line.length <= 75)).toBe(true);
    expect(file.replace(/\r\n/g, "")).not.toContain("\n");
    expect(unfold(file)).toContain(`PHOTO;ENCODING=b;TYPE=JPEG:${photoJpeg}`);
  });
});
