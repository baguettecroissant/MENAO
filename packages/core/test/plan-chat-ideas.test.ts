import { describe, expect, it } from "vitest";
import { chatIdeas } from "../src/plan-chat-ideas";

const byTrade = {
  couvreur: ["surface du toit", "prix des tuiles"],
  peintre: ["murs", "litres"],
  terrassier: ["terre à évacuer", "tranchée"],
};
const plans = { common: ["durée", "contrôle"], general: ["peinture", "carrelage"] };

describe("chatIdeas (F-408)", () => {
  it("un seul métier : ses deux questions, puis celles de tous", () => {
    expect(chatIdeas(plans, ["couvreur"], byTrade)).toEqual([
      "surface du toit",
      "prix des tuiles",
      "durée",
      "contrôle",
    ]);
  });

  it("plusieurs métiers : la première question de chacun", () => {
    expect(chatIdeas(plans, ["peintre", "terrassier", "couvreur"], byTrade)).toEqual([
      "murs",
      "terre à évacuer",
      "durée",
      "contrôle",
    ]);
  });

  it("aucun métier connu : les questions générales", () => {
    expect(chatIdeas(plans, ["demolition"], byTrade)).toEqual([
      "peinture",
      "carrelage",
      "durée",
      "contrôle",
    ]);
  });

  it("ne garde que la place des questions générales, et rien s'il n'y en a pas", () => {
    expect(chatIdeas({ common: ["a", "b", "c"], general: ["d"] }, ["couvreur"], byTrade)).toEqual([
      "surface du toit",
      "a",
      "b",
      "c",
    ]);
    expect(chatIdeas({ common: ["a", "b"], general: [] }, ["couvreur"], byTrade)).toEqual([
      "a",
      "b",
    ]);
  });
});
