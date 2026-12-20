import { COMMERCIAL_SECTORS, type TowerInput } from "@menao/core";
import { JOB_SIZE_DAYS, type JobSizeView } from "../job-size";
import { DEMO_TRADES, demoArtisans, demoId, demoToday, demoTradeLabel, seeded } from "./world";

/**
 * Tour de contrôle de démonstration (ADR 0423) : la flotte cible fictive (ADR 0425), répartie entre
 * les métiers et les secteurs, des demandes, des campagnes et leurs dépenses. Toujours les mêmes
 * chiffres (tirage à graine fixe), datés du mois de `today`.
 */

const pad = (n: number) => String(n).padStart(2, "0");

export function demoTowerInput(realToday: string): TowerInput {
  const random = seeded(11);
  const today = demoToday(realToday);
  const month = today.slice(0, 8);
  const lastDay = Number(today.slice(8, 10));
  const day = (n: number) => `${month}${pad(Math.max(1, Math.min(lastDay, n)))}`;
  const postalCode = (sector: number) =>
    COMMERCIAL_SECTORS.find((s) => s.number === sector)?.postalCodes[0] ?? "06000";

  // Mêmes artisans que le reste de la démonstration (monde fictif commun).
  const artisans: TowerInput["artisans"][number][] = demoArtisans(today).map((a) => ({
    id: a.id,
    name: a.name,
    postalCode: a.postalCode,
    city: a.city,
    trades: a.tradeCodes,
    validatedOn: a.validatedOn,
    target: a.target,
    trial: a.trial,
    trialEnd: a.trialEnd,
    paused: a.paused,
    absent: false,
    visible: a.visible,
    received: a.received > 0 ? { [a.tradeCodes[0] ?? "plombier"]: a.received } : {},
    direct: random() < 0.2 ? 1 : 0,
    received30: a.received + (random() < 0.5 ? 1 : 0),
    last: a.received > 0 ? day(4 + Math.floor(random() * 12)) : null,
    zone: a.zone,
  }));

  const campaigns: TowerInput["campaigns"][number][] = [];
  const requests: TowerInput["requests"][number][] = [];
  const campaign = (
    id: string,
    name: string,
    channel: string,
    trade: string,
    sector: number,
    dailyBudget: number,
    status: "active" | "en_pause" | "brouillon",
    spendPerDay: number,
    attributed: number,
  ) => {
    const days =
      status === "brouillon"
        ? []
        : Array.from({ length: Math.max(0, lastDay - 2) }, (_, i) => ({
            day: day(i + 2),
            spend: Math.round(spendPerDay * (0.7 + random() * 0.6)),
            clicks: Math.round(4 + random() * 10),
          }));
    campaigns.push({
      id,
      code: id,
      name,
      channel,
      trade,
      sector,
      dailyBudget,
      status,
      link: channel === "google" ? "https://ads.google.com/" : null,
      notes: null,
      createdOn: `${month}01`,
      // Campagnes Meta : rattachées et relevées automatiquement (ADR 0424).
      externalId: channel === "meta" ? `12021${String(1000000000 + campaigns.length)}` : null,
      auto: channel === "meta",
      days,
      totalSpend: days.reduce((sum, d) => sum + d.spend, 0),
      projects: attributed + 2,
    });
    for (let i = 0; i < attributed; i += 1) {
      requests.push({
        day: day(2 + Math.floor(random() * 14)),
        trade,
        postalCode: postalCode(sector),
        campaign: id,
        count: 1,
        artisans: 2 + Math.floor(random() * 2),
      });
    }
  };
  campaign(
    "demo-plombier-nice-g",
    "Plombier Nice, recherche Google",
    "google",
    "plombier",
    1,
    1500,
    "active",
    1400,
    9,
  );
  campaign(
    "demo-plombier-nice-m",
    "Plombier Nice, Facebook",
    "meta",
    "plombier",
    1,
    1000,
    "active",
    900,
    3,
  );
  campaign(
    "demo-elec-antibes-g",
    "Électricien Antibes, recherche Google",
    "google",
    "electricien",
    3,
    800,
    "active",
    800,
    6,
  );
  campaign(
    "demo-clim-cannes-m",
    "Climatisation Cannes, Instagram",
    "meta",
    "climaticien",
    4,
    2000,
    "active",
    2100,
    5,
  );
  campaign(
    "demo-peintre-grasse-m",
    "Peintre Grasse, Facebook",
    "meta",
    "peintre",
    5,
    600,
    "en_pause",
    500,
    2,
  );
  campaign(
    "demo-macon-nice-g",
    "Maçon Nice, recherche Google",
    "google",
    "macon",
    1,
    1200,
    "active",
    1250,
    7,
  );
  campaign(
    "demo-couvreur-menton-f",
    "Couvreur Menton, flyers",
    "flyer",
    "couvreur",
    2,
    0,
    "brouillon",
    0,
    0,
  );

  // Demandes sans campagne : de quoi expliquer ce que les artisans de chaque case ont reçu.
  for (const [trade] of DEMO_TRADES) {
    for (const sector of COMMERCIAL_SECTORS) {
      const code = postalCode(sector.number);
      const got = artisans
        .filter((a) => a.postalCode === code)
        .reduce((sum, a) => sum + (a.received[trade] ?? 0), 0);
      const paid = requests
        .filter((q) => q.trade === trade && q.postalCode === code)
        .reduce((sum, q) => sum + q.artisans, 0);
      let left = Math.max(0, got - paid);
      while (left > 0) {
        const served = Math.min(left, 1 + Math.floor(random() * 3));
        left -= served;
        requests.push({
          day: day(1 + Math.floor(random() * 16)),
          trade,
          postalCode: code,
          campaign: null,
          count: 1,
          artisans: served,
        });
      }
    }
  }
  requests.sort((a, b) => a.day.localeCompare(b.day));

  return {
    month: `${month}01`,
    today,
    defaultTarget: 4,
    spendCap: 8000,
    requestCost: 3300,
    priority: true,
    trades: DEMO_TRADES.map(([code, label]) => ({ code, label })),
    artisans,
    requests,
    campaigns,
  };
}

/** Taille des demandes de démonstration (F-334, ADR 0517) : chiffres fixes, sans lecture. */
export function demoJobSize(): JobSizeView {
  return {
    days: JOB_SIZE_DAYS,
    inRangePercent: 92,
    grave: 0,
    refusedSmall: 7,
    refusedBig: 2,
    rows: (
      [
        ["plombier", "Changer un robinet", "depannage", 8_000, 40_000, 96, 0],
        ["plombier", "Salle de bains complète", "renovation", 800_000, 2_500_000, 91, 1],
        ["electricien", "Remise aux normes", "renovation", 300_000, 1_200_000, 88, 2],
        ["macon", "Extension", "gros_chantier", 3_000_000, 12_000_000, 93, 0],
        ["serrurier", "Ouverture de porte", "depannage", 9_000, 30_000, 98, 0],
        ["peintre", "Repeindre une pièce", "petits_travaux", 50_000, 250_000, 79, 4],
      ] as const
    ).map(([trade, workType, sizeClass, lowCents, highCents, rate, refused]) => ({
      key: workType,
      trade: demoTradeLabel(trade),
      workType,
      sizeClass,
      scale: { lowCents, highCents },
      inRangePercent: rate,
      refused,
    })),
    noMatch: [
      { projectId: demoId("b1", 7), commune: "Antibes", sizeClass: "gros_chantier" },
      { projectId: demoId("b1", 23), commune: "Grasse", sizeClass: "depannage" },
      { projectId: demoId("b1", 41), commune: "Menton", sizeClass: "renovation" },
    ],
  };
}
