import { searchWorks } from "@menao/core";
import { describe, expect, it, vi } from "vitest";
import { createCatalogueReader } from "./catalogue-reader";

const HOUR = 60 * 60_000;

const raw = (trade: string, ...names: string[]) => ({
  trade,
  pricesOn: "2026-12-25",
  supplies: [],
  works: names.map((designation, i) => ({
    code: `${trade}_${i}`,
    designation,
    description: null,
    unit: "u",
    vatRateBp: 1000,
    hoursMilli: 500,
    family: "Divers",
    keywords: [],
    reference: null,
    essential: true,
    parts: [],
  })),
});

/** Téléphone d'essai : ses fichiers, son réseau et sa montre. */
function phone({ files = {} as Record<string, string>, at = 1_000_000 * HOUR } = {}) {
  const clock = { at };
  const answers = new Map<string, unknown>();
  const fetchTrade = vi.fn(async (trade: string) => {
    if (!answers.has(trade)) throw new Error("réseau");
    return answers.get(trade);
  });
  const make = () =>
    createCatalogueReader({
      fetchTrade,
      store: {
        read: async (trade) => files[trade] ?? null,
        write: async (trade, text) => {
          files[trade] = text;
        },
      },
      now: () => clock.at,
      breathe: async () => {},
    });
  return { clock, answers, fetchTrade, files, make };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const names = (reader: ReturnType<ReturnType<typeof phone>["make"]>, trade: string) => {
  const state = reader.states().get(trade);
  return state && state !== "failed" ? state.catalogue.works.map((w) => w.designation) : state;
};

describe("createCatalogueReader : les ouvrages MENAO sur le téléphone", () => {
  it("lit chaque métier une fois, et le garde la journée", async () => {
    const p = phone();
    p.answers.set("plombier", raw("plombier", "Pose d'un évier"));
    const reader = p.make();
    const changed = vi.fn();
    reader.subscribe(changed);
    reader.want(["plombier"]);
    reader.want(["plombier", "plombier"]);
    await settle();
    expect(names(reader, "plombier")).toEqual(["Pose d'un évier"]);
    expect(changed).toHaveBeenCalledTimes(1);
    p.clock.at += 23 * HOUR;
    reader.want(["plombier"]);
    // Application fermée puis rouverte : la copie du téléphone suffit.
    const reopened = p.make();
    reopened.want(["plombier"]);
    await settle();
    expect(names(reopened, "plombier")).toEqual(["Pose d'un évier"]);
    expect(p.fetchTrade).toHaveBeenCalledTimes(1);
  });

  it("prépare la recherche et rattache chaque ouvrage à son métier", async () => {
    const p = phone();
    p.answers.set("plombier", raw("plombier", "Pose d'un évier", "Pose d'un lavabo"));
    const reader = p.make();
    reader.want(["plombier"]);
    await settle();
    const state = reader.states().get("plombier");
    if (!state || state === "failed") throw new Error("catalogue attendu");
    expect(searchWorks(state.index, "evier")).toMatchObject([
      { code: "plombier_0", trade: "plombier" },
    ]);
  });

  it("le lendemain, l'ancienne copie s'affiche d'abord, puis la nouvelle", async () => {
    const p = phone();
    p.answers.set("plombier", raw("plombier", "Pose d'un évier"));
    p.make().want(["plombier"]);
    await settle();
    p.clock.at += 25 * HOUR;
    p.answers.set("plombier", raw("plombier", "Pose d'un évier", "Pose d'un bidet"));
    const reader = p.make();
    const seen: unknown[] = [];
    reader.subscribe(() => seen.push(names(reader, "plombier")));
    reader.want(["plombier"]);
    await settle();
    expect(seen).toEqual([["Pose d'un évier"], ["Pose d'un évier", "Pose d'un bidet"]]);
  });

  it("même contenu le lendemain : rien n'est refait", async () => {
    const p = phone();
    p.answers.set("plombier", raw("plombier", "Pose d'un évier"));
    const reader = p.make();
    reader.want(["plombier"]);
    await settle();
    const before = reader.states();
    p.clock.at += 25 * HOUR;
    reader.want(["plombier"]);
    await settle();
    expect(p.fetchTrade).toHaveBeenCalledTimes(2);
    expect(reader.states()).toBe(before);
    reader.want(["plombier"]);
    await settle();
    expect(p.fetchTrade).toHaveBeenCalledTimes(2);
  });

  it("sans réseau, l'ancienne copie sert encore", async () => {
    const p = phone();
    p.answers.set("plombier", raw("plombier", "Pose d'un évier"));
    p.make().want(["plombier"]);
    await settle();
    p.clock.at += 40 * 24 * HOUR;
    p.answers.clear();
    const reader = p.make();
    reader.want(["plombier"]);
    await settle();
    expect(names(reader, "plombier")).toEqual(["Pose d'un évier"]);
  });

  it("jamais lue et pas de réseau : l'échec se voit, « Réessayer » reprend", async () => {
    const p = phone();
    p.answers.set("macon", raw("macon", "Chape"));
    const reader = p.make();
    reader.want(["plombier", "macon"]);
    await settle();
    expect(names(reader, "plombier")).toBe("failed");
    expect(names(reader, "macon")).toEqual(["Chape"]);
    p.answers.set("plombier", raw("plombier", "Pose d'un évier"));
    reader.retry();
    expect(names(reader, "plombier")).toBeUndefined();
    await settle();
    expect(names(reader, "plombier")).toEqual(["Pose d'un évier"]);
    expect(p.fetchTrade).toHaveBeenCalledTimes(3);
  });

  it("copie abîmée ou d'une autre version : relue à la source", async () => {
    const p = phone({
      files: { plombier: "{", macon: JSON.stringify({ v: 0, at: 1, body: "{}" }) },
    });
    p.answers.set("plombier", raw("plombier", "Pose d'un évier"));
    p.answers.set("macon", raw("macon", "Chape"));
    const reader = p.make();
    reader.want(["plombier", "macon"]);
    await settle();
    expect(names(reader, "plombier")).toEqual(["Pose d'un évier"]);
    expect(names(reader, "macon")).toEqual(["Chape"]);
  });
});
