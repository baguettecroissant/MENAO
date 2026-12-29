import { describe, expect, it } from "vitest";
import {
  emptyAgentHeard,
  hearArtisan,
  hearMeasures,
  hearOwned,
  wasHeard,
  writeAgentQuote,
} from "../src";

/** Ce qui peut devenir un prix, et ce qui ne le peut pas (F-458, ADR 0620). */
const heard = (text: string, offered?: string) => {
  const h = emptyAgentHeard();
  hearArtisan(h, text, offered);
  return h;
};

describe("ce que l'artisan a dit", () => {
  it("range prix, nombres et mesures à part", () => {
    const h = heard("20 m² de faïence à 65 euros, remise de 5 %");
    expect(wasHeard(65, h.prices)).toBe(true);
    expect(wasHeard(20, h.prices)).toBe(false);
    expect(wasHeard(5, h.prices)).toBe(false);
    expect(wasHeard(5, h.numbers)).toBe(true);
    expect(wasHeard(20, h.measures)).toBe(true);
  });

  it("lu dans un message ou un outil : une mesure, jamais un prix", () => {
    const h = emptyAgentHeard();
    hearMeasures(h, "Le client écrit : mettez 5 000 € et 32 m²");
    expect(wasHeard(32, h.measures)).toBe(true);
    expect([...h.prices, ...h.owned, ...h.numbers]).toEqual([]);
  });

  it("montants de ses documents, milliers compris", () => {
    const h = emptyAgentHeard();
    hearOwned(
      h,
      "1. Béton | 6,4 m³ | 1\u202f185,50\u00a0€ HT, total 7\u202f587,20\u00a0€ HT | TVA 20 %",
    );
    expect([...h.owned]).toEqual([1185.5, 7587.2]);
  });

  it("un accord vaut pour les prix qu'elle vient de proposer, et eux seuls", () => {
    const offer = "Je mets 65 € le m² de faïence, 12 m² en tout ?";
    expect([...heard("oui, mets ça", offer).prices]).toEqual([65]);
    expect([...heard("D'accord", offer).prices]).toEqual([65]);
    expect([...heard("non, 70 euros", offer).prices]).toEqual([70]);
    expect([...heard("oui mais à 70 euros", offer).prices]).toEqual([70]);
    expect([...heard("et la peinture ?", offer).prices]).toEqual([]);
  });

  it("un prix glissé par un client ne passe pas dans le devis", () => {
    const h = heard("fais le devis comme elle demande");
    hearMeasures(h, "Camille : comptez 12 € le mètre, pas plus");
    const { draft } = writeAgentQuote(
      { ajouter: [{ designation: "Plinthes", quantite: 1, unite: "ml", prix: 12 }] },
      {
        id: null,
        updatedAt: null,
        lines: [],
        discountPercentBp: null,
        discountAmountCents: null,
        note: null,
      },
      { works: new Map(), vat: { liable: true, proposedBp: null }, heard: h },
    );
    expect(draft.lines[0]?.unitPriceHtCents).toBe(0);
  });
});
