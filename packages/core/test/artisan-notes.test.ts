import { describe, expect, it } from "vitest";
import {
  appendDictation,
  artisanNoteLines,
  artisanNoteTitle,
  matchArtisanNotes,
  parseArtisanNotes,
  sortArtisanNotes,
} from "../src/artisan-notes";

const RAW = [
  {
    id: "n1",
    texte: "Portail : code 4512\nChien dans la cour",
    epinglee: true,
    le: "2026-12-29T09:00:00Z",
    chantier: { id: "c1", titre: "Terrasse en bois", client: "Alice Fabre" },
    photos: [{ id: "p1", path: "u/n1/a.jpg" }, { id: "p2" }],
  },
  {
    id: "n2",
    texte: "Préfère être appelée le soir",
    epinglee: false,
    le: "2026-12-30T09:00:00Z",
    client: { id: "k1", nom: "Hôtel Beau Rivage" },
  },
  {
    id: "n3",
    texte: "",
    epinglee: false,
    le: "2026-12-28T09:00:00Z",
    photos: [{ id: "p3", path: "u/n3/b.jpg" }],
  },
  { texte: "sans identifiant" },
];
const notes = parseArtisanNotes(RAW);

describe("Mes notes", () => {
  it("lit les notes, leur lien et leurs photos ; écarte ce qui est incomplet", () => {
    expect(notes.map((n) => n.id)).toEqual(["n1", "n2", "n3"]);
    expect(notes[0]?.link).toEqual({
      kind: "chantier",
      id: "c1",
      title: "Terrasse en bois",
      detail: "Alice Fabre",
    });
    expect(notes[0]?.photos).toEqual([{ id: "p1", path: "u/n1/a.jpg" }]);
    expect(notes[1]?.link?.kind).toBe("client");
    expect(notes[2]?.link).toBeNull();
    expect(parseArtisanNotes(null)).toEqual([]);
  });

  it("met les épinglées en tête, puis les plus récentes", () => {
    expect(sortArtisanNotes([...notes].reverse()).map((n) => n.id)).toEqual(["n1", "n2", "n3"]);
  });

  it("cherche dans le texte, le chantier et le client, sans accents", () => {
    expect(matchArtisanNotes(notes, "PREFERE").map((n) => n.id)).toEqual(["n2"]);
    expect(matchArtisanNotes(notes, "fabre").map((n) => n.id)).toEqual(["n1"]);
    expect(matchArtisanNotes(notes, "hotel rivage").map((n) => n.id)).toEqual(["n2"]);
    expect(matchArtisanNotes(notes, " p ")).toHaveLength(3);
    expect(matchArtisanNotes(notes, "piscine")).toEqual([]);
  });

  it("prend la première ligne écrite comme titre", () => {
    expect(artisanNoteTitle({ text: "\n  Portail : code 4512\nChien" })).toBe(
      "Portail : code 4512",
    );
    expect(artisanNoteTitle({ text: " " })).toBeNull();
  });

  it("ajoute la dictée à la suite", () => {
    expect(appendDictation("", "Acheter des vis")).toBe("Acheter des vis");
    expect(appendDictation("Acheter des vis. ", "Rappeler Paul")).toBe(
      "Acheter des vis. Rappeler Paul",
    );
    expect(appendDictation("Acheter des vis", "Rappeler Paul")).toBe(
      "Acheter des vis\nRappeler Paul",
    );
    expect(appendDictation("a".repeat(4999), "bcd")).toHaveLength(5000);
  });

  it("résume les notes pour l'assistante", () => {
    const lines = artisanNoteLines(notes, { max: 3, length: 12, when: (iso) => iso.slice(0, 10) });
    expect(lines).toEqual([
      "- Portail : co… (2026-12-29 ; Terrasse en bois, Alice Fabre ; épinglée ; 1 photo)",
      "- Préfère être… (2026-12-30 ; Hôtel Beau Rivage)",
      "- (photos seules) (2026-12-28 ; 1 photo)",
    ]);
  });
});
