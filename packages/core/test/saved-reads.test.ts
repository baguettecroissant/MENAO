import { describe, expect, it } from "vitest";
import {
  EMPTY_IMAGE,
  forgetSavedReads,
  isSavedRead,
  openSavedReads,
  savableData,
  saveReads,
  SAVED_READ_MAX_CHARS,
  SAVED_READS_MAX_AGE_MS,
  SAVED_READS_MAX_CHARS,
  withoutDeadLinks,
  type ReadStorage,
} from "../src/saved-reads";

function memory(): ReadStorage & { all: Map<string, string> } {
  const all = new Map<string, string>();
  return {
    all,
    get length() {
      return all.size;
    },
    key: (i) => [...all.keys()][i] ?? null,
    getItem: (k) => all.get(k) ?? null,
    setItem: (k, v) => void all.set(k, v),
    removeItem: (k) => void all.delete(k),
  };
}

const NOW = Date.parse("2027-01-01T08:00:00Z");
const who = { owner: "compte-a:patron", build: "v1" };
const company = ["pro", "entreprise"];

describe("mémoire des écrans sur l'appareil", () => {
  it("reprend une lecture avec sa vraie date", () => {
    const storage = memory();
    expect(openSavedReads(storage, who, NOW)).toEqual([]);
    saveReads(storage, who, [{ key: company, data: { name: "Exemple" }, at: NOW - 1000 }]);
    expect(openSavedReads(storage, who, NOW)).toEqual([
      { key: company, data: { name: "Exemple" }, at: NOW - 1000 },
    ]);
  });

  it("efface tout pour un autre compte, une autre place ou une autre version", () => {
    for (const other of [
      { ...who, owner: "compte-b:patron" },
      { ...who, owner: "compte-a:ouvrier" },
      { ...who, build: "v2" },
    ]) {
      const storage = memory();
      openSavedReads(storage, who, NOW);
      saveReads(storage, who, [{ key: company, data: 1, at: NOW }]);
      expect(openSavedReads(storage, other, NOW)).toEqual([]);
      expect(storage.all.size).toBe(1);
      // L'ancien compte, resté ouvert dans un autre onglet, n'écrit plus.
      saveReads(storage, who, [{ key: company, data: 1, at: NOW }]);
      expect(storage.all.size).toBe(1);
    }
  });

  it("n'écrit plus rien après l'effacement, et laisse le reste du stockage", () => {
    const storage = memory();
    storage.setItem("autre", "x");
    openSavedReads(storage, who, NOW);
    saveReads(storage, who, [{ key: company, data: 1, at: NOW }]);
    forgetSavedReads(storage);
    saveReads(storage, who, [{ key: company, data: 1, at: NOW }]);
    expect([...storage.all.keys()]).toEqual(["autre"]);
  });

  it("oublie une lecture trop vieille, du futur ou illisible", () => {
    const storage = memory();
    openSavedReads(storage, who, NOW);
    saveReads(storage, who, [
      { key: company, data: 1, at: NOW - SAVED_READS_MAX_AGE_MS },
      { key: ["pro", "secretaire"], data: 1, at: NOW + 60_000 },
    ]);
    storage.setItem('menao.lecture.["pro","equipe"]', "{abîmé");
    expect(openSavedReads(storage, who, NOW)).toEqual([]);
    expect(storage.all.size).toBe(1);
  });

  it("garde les écrans du menu seulement", () => {
    for (const key of [
      company,
      ["pro", "accueil", "id"],
      ["pro", "agenda", "elements", "id", "2027-01-01", "2027-01-08"],
      ["pro", "argent", "factures", "id"],
      ["client", "accueil"],
      ["commercial", "journee"],
    ])
      expect(isSavedRead(key)).toBe(true);
    for (const key of [
      ["admin", "accueil"],
      ["pro"],
      ["pro", "argent"],
      ["pro", "argent", "clients", "id"],
      ["pro", "devis-editeur", "id"],
      ["pro", "devis-apercu", "id"],
      ["pro", "devis-envoi", "id"],
      ["pro", "signalement", "id"],
      ["pro", "adresse-factures", "id"],
      ["pro", "courriers", "id"],
      ["client", "logement"],
      ["client", "devis", "id"],
      ["commercial", "facturation"],
      ["commercial", "releve", "id"],
    ])
      expect(isSavedRead(key)).toBe(false);
  });

  it("retire IBAN, adresses et positions", () => {
    expect(
      savableData({
        iban: { value: "FR76" },
        client_email: "a@example.test",
        comptable: "Chaque mois · compta@example.test",
        chantiers: [{ adresse: "1 rue Exemple", ville_nom: "Nice", iban: "FR76" }],
        stops: [{ id: "a", lat: 1, lng: 2 }],
        travel: { home: { lat: 1, lng: 2 }, points: { a: { lat: 1, lng: 2 } } },
      }),
    ).toEqual({
      iban: null,
      client_email: "",
      comptable: "Chaque mois",
      chantiers: [{ adresse: "", ville_nom: "Nice", iban: "" }],
      stops: [{ id: "a", lat: null, lng: null }],
      travel: { points: {} },
    });
  });

  it("nettoie un très long texte sans bloquer la page", () => {
    const long = "a".repeat(300_000) + "@";
    const start = performance.now();
    expect(savableData(long)).toBe(long);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("ne garde pas ce qui ne se range pas tel quel", () => {
    expect(savableData({ day: new Date(NOW) })).toBeUndefined();
    expect(savableData({ all: new Map() })).toBeUndefined();
    expect(savableData(undefined)).toBeUndefined();
    expect(savableData({ a: undefined, b: null })).toEqual({ b: null });
  });

  it("remplace les photos dont le lien a expiré, garde les autres", () => {
    const link = (end: number) => {
      const payload = btoa(JSON.stringify({ url: "x", exp: Math.floor(end / 1000) }));
      return `https://exemple.test/storage/v1/object/sign/photos/a.webp?token=e30.${payload}.s`;
    };
    const live = link(NOW + 3_600_000);
    const open = "https://exemple.test/storage/v1/object/public/avatars/a.webp";
    expect(
      withoutDeadLinks(
        { live, open, dead: [link(NOW - 1000)], odd: `${open.replace("public", "sign")}` },
        NOW,
      ),
    ).toEqual({ live, open, dead: [EMPTY_IMAGE], odd: EMPTY_IMAGE });
  });

  it("plafonne chaque lecture et l'ensemble, les plus anciennes d'abord", () => {
    const storage = memory();
    openSavedReads(storage, who, NOW);
    const key = (i: number) => ["pro", "agenda", `p${i}`];
    saveReads(storage, who, [{ key: key(0), data: "x".repeat(SAVED_READ_MAX_CHARS), at: NOW }]);
    expect(storage.all.size).toBe(1);
    const block = "x".repeat(SAVED_READ_MAX_CHARS - 100);
    const count = Math.ceil(SAVED_READS_MAX_CHARS / SAVED_READ_MAX_CHARS) + 2;
    for (let i = 0; i < count; i++)
      saveReads(storage, who, [{ key: key(i), data: block, at: NOW - count + i }]);
    const kept = openSavedReads(storage, who, NOW).map((r) => r.key[2]);
    expect(kept).not.toContain("p0");
    expect(kept).toContain(`p${count - 1}`);
    expect(kept.length * block.length).toBeLessThanOrEqual(SAVED_READS_MAX_CHARS);
  });

  it("ignore un stockage refusé ou plein", () => {
    const refused = new Proxy(memory(), {
      get() {
        throw new Error("refusé");
      },
    });
    expect(openSavedReads(refused, who, NOW)).toEqual([]);
    expect(() => saveReads(refused, who, [])).not.toThrow();
    expect(() => forgetSavedReads(refused)).not.toThrow();

    const full = memory();
    openSavedReads(full, who, NOW);
    full.setItem = () => {
      throw new Error("plein");
    };
    saveReads(full, who, [{ key: company, data: 1, at: NOW }]);
    expect(full.all.size).toBe(0);
  });
});
