import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPANY_SEARCH_DOWN_MS } from "../src/company-search";
import { createCompanySearch } from "../src/company-search-run";

// Entreprise fictive.
const company = (name: string) => ({
  siren: "123456789",
  nom_raison_sociale: name,
  etat_administratif: "A",
  siege: { siret: "12345678900012", etat_administratif: "A" },
});
const answer = (status: number, name = "ANNUAIRE EXEMPLE") => ({
  ok: status === 200,
  status,
  json: () => Promise.resolve({ results: [company(name)] }),
});
const fromInsee = { status: "ok", results: [company("INSEE EXEMPLE")] };
const names = (results: { name: string }[]) => results.map((r) => r.name);

function setup(options: { annuaire?: unknown; backup?: unknown } = {}) {
  const annuaire = vi.fn((_url: string, _signal: AbortSignal) =>
    Promise.resolve(options.annuaire ?? answer(200)).then((r) => {
      if (r instanceof Error) throw r;
      return r as ReturnType<typeof answer>;
    }),
  );
  const backup = vi.fn((_q: string, _signal: AbortSignal) =>
    Promise.resolve("backup" in options ? options.backup : fromInsee),
  );
  const clock = { now: 1_000_000 };
  const search = createCompanySearch({
    annuaire,
    backup,
    now: () => clock.now,
    wait: () => Promise.resolve(),
  });
  return { annuaire, backup, clock, search };
}

describe("recherche d'entreprise avec secours", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("annuaire disponible : l'INSEE n'est jamais appelé, et le nom déjà cherché est gardé", async () => {
    const { annuaire, backup, search } = setup();
    expect(names(await search("  exemple "))).toEqual(["ANNUAIRE EXEMPLE"]);
    await search("EXEMPLE");
    expect(annuaire).toHaveBeenCalledTimes(1);
    expect(backup).not.toHaveBeenCalled();
  });

  it("moins de 3 caractères : aucune recherche", async () => {
    const { annuaire, search } = setup();
    expect(await search(" ab ")).toEqual([]);
    expect(annuaire).not.toHaveBeenCalled();
  });

  it.each([
    ["en panne (503)", answer(503)],
    ["trop sollicité (429)", answer(429)],
    ["coupé", new TypeError("Failed to fetch")],
  ])("annuaire %s : l'INSEE répond dès le premier échec", async (_label, failure) => {
    const { annuaire, backup, search } = setup({ annuaire: failure });
    const onRetry = vi.fn();
    expect(names(await search("exemple", undefined, onRetry))).toEqual(["INSEE EXEMPLE"]);
    expect(annuaire).toHaveBeenCalledTimes(1);
    expect(backup).toHaveBeenCalledWith("exemple", expect.any(AbortSignal));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("annuaire muet : l'INSEE prend le relais au bout de 5 secondes", async () => {
    const backup = vi.fn(() => Promise.resolve(fromInsee as unknown));
    const search = createCompanySearch({
      annuaire: (_url, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener("abort", () => reject(new Error("AbortError"))),
        ),
      backup,
    });
    const results = search("exemple");
    await vi.advanceTimersByTimeAsync(4900);
    expect(backup).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(names(await results)).toEqual(["INSEE EXEMPLE"]);
  });

  it("panne connue : l'INSEE d'abord pendant une minute, puis l'annuaire de nouveau", async () => {
    const { annuaire, backup, clock, search } = setup({ annuaire: answer(503) });
    await search("premier");
    await search("deuxieme");
    expect(annuaire).toHaveBeenCalledTimes(1);
    expect(backup).toHaveBeenCalledTimes(2);
    clock.now += COMPANY_SEARCH_DOWN_MS;
    await search("troisieme");
    expect(annuaire).toHaveBeenCalledTimes(2);
  });

  it("aucune entreprise trouvée à l'INSEE : liste vide, sans autre essai", async () => {
    const { annuaire, search } = setup({
      annuaire: answer(503),
      backup: { status: "ok", results: [] },
    });
    expect(await search("inconnue")).toEqual([]);
    expect(annuaire).toHaveBeenCalledTimes(1);
  });

  it("INSEE aussi en panne : deux autres essais de l'annuaire, puis une erreur", async () => {
    const { annuaire, backup, search } = setup({ annuaire: answer(503), backup: null });
    await expect(search("exemple")).rejects.toThrow("indisponible");
    expect(annuaire).toHaveBeenCalledTimes(3);
    expect(backup).toHaveBeenCalledTimes(1);
  });

  it("secours qui échoue : l'annuaire revenu entre-temps répond", async () => {
    const { annuaire, search } = setup({ backup: null });
    annuaire.mockResolvedValueOnce(answer(502));
    expect(names(await search("exemple"))).toEqual(["ANNUAIRE EXEMPLE"]);
  });

  it("requête refusée par l'annuaire (400) : ni secours, ni nouvel essai", async () => {
    const { annuaire, backup, search } = setup({ annuaire: answer(400) });
    await expect(search("exemple")).rejects.toThrow("400");
    expect(annuaire).toHaveBeenCalledTimes(1);
    expect(backup).not.toHaveBeenCalled();
  });

  it("nouvelle saisie : la recherche abandonnée n'appelle plus rien", async () => {
    const { annuaire, backup, search } = setup({ annuaire: answer(503) });
    const controller = new AbortController();
    const results = search("exemple", controller.signal);
    controller.abort();
    await expect(results).rejects.toThrow("abandonnée");
    expect(annuaire).toHaveBeenCalledTimes(1);
    expect(backup).not.toHaveBeenCalled();
  });
});
