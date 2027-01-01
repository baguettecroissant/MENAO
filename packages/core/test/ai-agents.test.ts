import { describe, expect, it } from "vitest";
import {
  VOICE_ALERT_RATIO,
  assistantGauge,
  parseAiAgents,
  parseAssistantQuestions,
  questionsGauge,
  voiceGauge,
} from "../src/ai-agents";

describe("agents IA des formules (ADR 0231)", () => {
  const premium = {
    formule: "premium",
    agents: {
      voix_minutes: 300,
      secretaire: true,
      devis_conversation: true,
      comptable_avance: true,
      rappels: "sms",
      lignes: 1,
      recharges: true,
      import_catalogue: true,
      prix_a_jour: true,
      brouillon_devis: true,
      clients_pro: true,
    },
    mois: "2026-11-01",
    secondes_incluses: 18000,
    secondes_utilisees: 3600,
    secondes_recharge: 600,
    secondes_restantes: 15000,
    appels: [{ agent: "secretaire", secondes: 125, le: "2026-11-06T10:00:00+00:00" }],
  };

  it("lecture des droits : agents, minutes et derniers appels", () => {
    const state = parseAiAgents(premium);
    expect(state.plan).toBe("premium");
    expect(state.agents).toEqual({
      voiceMinutes: 300,
      secretary: true,
      conversationalQuote: true,
      advancedAccounting: true,
      reminders: "sms",
      lines: 1,
      topUps: true,
      // Appels d'offres : formule Ultimate seulement (ADR 0287).
      tenders: false,
      // Import de catalogue et prix à jour : Premium et Ultimate (ADR 0363).
      catalogImport: true,
      priceUpdates: true,
      // Brouillon de devis dès l'acceptation : Premium et Ultimate (ADR 0433).
      quoteDraft: true,
      // Clients professionnels du carnet : Premium et Ultimate (ADR 0480).
      clientsPro: true,
      situations: false,
      installments: false,
    });
    // Formule Base, ou réponse sans ces droits : rien n'est accordé par défaut.
    expect(parseAiAgents({ agents: {} }).agents.catalogImport).toBe(false);
    expect(parseAiAgents({ agents: {} }).agents.priceUpdates).toBe(false);
    expect(parseAiAgents({ agents: {} }).agents.quoteDraft).toBe(false);
    expect(parseAiAgents({ agents: {} }).agents.clientsPro).toBe(false);
    expect(parseAiAgents({ agents: { appels_offres: true } }).agents.tenders).toBe(true);
    expect(state.calls).toEqual([
      { agent: "secretaire", seconds: 125, at: "2026-11-06T10:00:00+00:00" },
    ]);
  });

  it("sans formule ou réponse illisible : aucun agent vocal", () => {
    const state = parseAiAgents(null);
    expect(state.plan).toBeNull();
    expect(state.agents.secretary).toBe(false);
    expect(state.agents.voiceMinutes).toBe(0);
    expect(state.agents.reminders).toBe("non");
    expect(parseAiAgents({ agents: { rappels: "fax" } }).agents.reminders).toBe("non");
  });

  it("jauge : minutes entières, part utilisée, niveau d'alerte", () => {
    expect(voiceGauge(parseAiAgents(premium))).toEqual({
      usedMinutes: 60,
      includedMinutes: 300,
      topUpMinutes: 10,
      remainingMinutes: 250,
      ratio: 0.2,
      level: "ok",
    });
    const nearly = parseAiAgents({
      ...premium,
      secondes_utilisees: 14400,
      secondes_restantes: 4200,
    });
    expect(voiceGauge(nearly).level).toBe("alerte");
    expect(voiceGauge(nearly).ratio).toBe(VOICE_ALERT_RATIO);
    const empty = parseAiAgents({ ...premium, secondes_utilisees: 18100, secondes_restantes: 0 });
    expect(voiceGauge(empty)).toMatchObject({ level: "epuise", ratio: 1, remainingMinutes: 0 });
  });

  it("minutes de l'assistante, à part de celles des appels (F-494)", () => {
    const state = parseAiAgents({
      ...premium,
      assistante: { incluses: 12000, utilisees: 11000, restantes: 1000 },
    });
    expect(assistantGauge(state)).toMatchObject({
      includedMinutes: 200,
      usedMinutes: 184,
      level: "alerte",
    });
    expect(voiceGauge(state).usedMinutes).toBe(60);
    // Base avant la mise à jour : aucun compteur, aucune jauge.
    expect(assistantGauge(parseAiAgents(premium)).level).toBe("sans_voix");
  });

  it("formule sans minutes : pas de jauge à remplir", () => {
    const base = parseAiAgents({ formule: "base", agents: { voix_minutes: 0 } });
    expect(voiceGauge(base)).toMatchObject({ includedMinutes: 0, ratio: 0, level: "sans_voix" });
  });
});

describe("questions écrites à l'assistante (ADR 0670)", () => {
  const at = (used: number, included = 800) =>
    questionsGauge({ included, used, remaining: Math.max(included - used, 0) });

  it("lit le compteur de l'entreprise ; rien sur une base pas encore à jour", () => {
    expect(parseAssistantQuestions({ incluses: 800, utilisees: 2, restantes: 798 })).toEqual({
      included: 800,
      used: 2,
      remaining: 798,
    });
    expect(parseAssistantQuestions(undefined)).toBeNull();
    expect(parseAiAgents({ agents: {} }).questions).toBeNull();
    expect(
      parseAiAgents({ questions: { incluses: 300, utilisees: 0, restantes: 300 } }).questions,
    ).toEqual({ included: 300, used: 0, remaining: 300 });
  });

  it("prévient à 80 %, s'arrête à la limite", () => {
    expect(at(639).level).toBe("ok");
    expect(at(640)).toMatchObject({ level: "alerte", ratio: 0.8 });
    expect(at(799).level).toBe("alerte");
    expect(at(800)).toMatchObject({ level: "epuise", ratio: 1 });
    // Formule baissée en cours de mois : au-delà de la limite, la jauge reste pleine.
    expect(at(700, 300)).toMatchObject({ level: "epuise", ratio: 1, remaining: 0 });
  });
});
