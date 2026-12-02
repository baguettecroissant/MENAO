/**
 * Tour de contrôle des demandes (F-221, ADR 0420) : chaque artisan en essai doit recevoir son
 * objectif de demandes. La base renvoie les chiffres du mois (admin_control_tower) ; ce module les
 * regroupe par case (un métier dans un secteur), mesure le retard de chaque case, calcule le
 * budget publicitaire conseillé et dresse la liste des actions du jour.
 *
 * - Un artisan appartient au secteur de son siège (code postal) et à chacun de ses métiers ; son
 *   objectif est partagé à parts égales entre ses métiers.
 * - Le retard est celui de l'artisan (demandes attendues à date moins demandes reçues, tous
 *   métiers confondus), réparti entre ses cases : acheter des demandes pour un artisan déjà servi
 *   par son autre métier ne sert à rien.
 * - Un artisan qui ne peut pas recevoir (pause, absence, fiche invisible) est compté à part : la
 *   publicité ne peut rien pour lui.
 * - Budget conseillé : demandes qui manquent d'ici la fin du mois ÷ artisans servis par demande ×
 *   coût d'une demande, étalé sur les jours restants, sous le plafond par artisan.
 *
 * Montants en centimes.
 */
import { ALPES_MARITIMES, ALPES_MARITIMES_COMMUNES } from "./alpes-maritimes";
import { COMMERCIAL_SECTORS } from "./commercial-sectors";
import { FLEET_TARGET } from "./fleet-target";
import { leadProgress, type LeadProgress } from "./lead-targets";
import { LOCAL_RADIUS_KM } from "./matching";

export const TOWER = {
  /** Artisans qui reçoivent une même demande, en moyenne (5 proposés, 3 contactés au plus). */
  artisansPerRequest: 2.5,
  /** Plafond de dépense par artisan et par mois (réglage `pub_plafond_artisan_mois`). */
  defaultSpendCap: 8000,
  /** Coût de référence d'une demande (réglage `pub_cout_demande_reference`). */
  defaultRequestCost: 3300,
  /** Au-delà, une demande coûte trop cher : la campagne est à couper. */
  maxRequestCost: 5000,
  /** Demandes attribuées à partir desquelles le coût observé d'une case remplace la référence. */
  minRequestsForCost: 5,
  /** Écart à partir duquel un changement de budget est proposé (15 %). */
  budgetTolerance: 0.15,
  /** Retard toléré dans une case : moins d'un demi-artisan, ou moins d'un dixième des suivis. */
  lateTolerance: 0.5,
  lateShare: 0.1,
  /** Part de sa présence sous laquelle un artisan n'est que de passage dans un secteur. */
  passingShare: 0.25,
  /** Part d'un secteur (en population) que la zone d'un artisan doit couvrir pour l'y compter. */
  minSectorCoverage: 0.1,
} as const;

/** Secteur « Autres » : code postal absent ou hors des secteurs. */
export const OTHER_SECTOR = 0;

/** Numéro du secteur d'un code postal (le premier secteur qui le cite), sinon OTHER_SECTOR. */
export function sectorOfPostalCode(postalCode: string | null | undefined): number {
  if (!postalCode) return OTHER_SECTOR;
  return COMMERCIAL_SECTORS.find((s) => s.postalCodes.includes(postalCode))?.number ?? OTHER_SECTOR;
}

/** Zone d'intervention d'un artisan, telle que la base la donne (ADR 0425). */
export type TowerZoneInput = {
  /** `rayon`, `communes`, `departements`, `regions` ou `france`. */
  mode: string;
  radiusKm: number | null;
  /** Adresse de départ. */
  lat: number | null;
  lng: number | null;
  /** Codes INSEE (mode `communes`). */
  communes: readonly string[];
  departements: readonly string[];
  regions: readonly string[];
};

export type SectorShare = { sector: number; share: number };

const EARTH_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;
function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const h =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}

function zoneCovers(
  zone: TowerZoneInput,
  commune: (typeof ALPES_MARITIMES_COMMUNES)[number],
): boolean {
  const [insee, , lat, lng] = commune;
  switch (zone.mode) {
    case "france":
      return true;
    case "regions":
      return zone.regions.includes(ALPES_MARITIMES.region);
    case "departements":
      return zone.departements.includes(ALPES_MARITIMES.departement);
    case "communes":
      return zone.communes.includes(insee);
    case "rayon":
      return (
        zone.lat !== null &&
        zone.lng !== null &&
        zone.radiusKm !== null &&
        distanceKm(zone.lat, zone.lng, lat, lng) <= zone.radiusKm
      );
    default:
      return false;
  }
}

/**
 * Présence d'un artisan dans les secteurs (ADR 0425) : au prorata de la population que sa zone
 * couvre dans chacun. Un secteur dont il couvre moins de 10 % est ignoré ; le total fait 1. Sans zone
 * connue, ou si elle ne couvre aucune commune du département : le secteur de son siège.
 */
export function sectorShares(
  zone: TowerZoneInput | null | undefined,
  postalCode: string | null | undefined,
): SectorShare[] {
  const home = [{ sector: sectorOfPostalCode(postalCode), share: 1 }];
  if (!zone) return home;
  // Population de chaque secteur, et part que la zone en couvre.
  const whole = new Map<number, number>();
  const covered = new Map<number, number>();
  for (const commune of ALPES_MARITIMES_COMMUNES) {
    const sector = sectorOfPostalCode(commune[1]);
    if (sector === OTHER_SECTOR) continue;
    whole.set(sector, (whole.get(sector) ?? 0) + commune[4]);
    if (zoneCovers(zone, commune)) covered.set(sector, (covered.get(sector) ?? 0) + commune[4]);
  }
  const kept = [...covered].filter(
    ([sector, value]) => value / (whole.get(sector) ?? Infinity) >= TOWER.minSectorCoverage,
  );
  const total = kept.reduce((a, [, value]) => a + value, 0);
  if (total <= 0) return home;
  return kept
    .map(([sector, value]) => ({ sector, share: value / total }))
    .sort((a, b) => b.share - a.share || a.sector - b.sector);
}

/**
 * Artisan de passage dans un secteur (ADR 0425) : il y a moins du quart de sa présence. Il compte
 * dans les chiffres de la case pour sa part, mais sa fiche se suit dans son secteur principal.
 */
export function isPassingThrough(
  artisan: { sectors: readonly SectorShare[] },
  sector: number,
): boolean {
  const share = artisan.sectors.find((s) => s.sector === sector)?.share ?? 0;
  return share < TOWER.passingShare;
}

export const AD_CAMPAIGN_STATUSES = ["brouillon", "active", "en_pause", "terminee"] as const;
export type AdCampaignStatus = (typeof AD_CAMPAIGN_STATUSES)[number];

export type TowerArtisanInput = {
  id: string;
  name: string;
  postalCode: string | null;
  city: string | null;
  /** Codes des métiers. */
  trades: readonly string[];
  /** AAAA-MM-JJ. */
  validatedOn: string;
  /** Objectif mensuel de demandes (0 : hors suivi). */
  target: number;
  trial: boolean;
  trialEnd: string | null;
  /** Zone d'intervention ; absente : l'artisan est compté dans le secteur de son siège. */
  zone?: TowerZoneInput | null;
  paused: boolean;
  absent: boolean;
  visible: boolean;
  /** Demandes reçues dans le mois, par métier (hors demandes directes). */
  received: Readonly<Record<string, number>>;
  direct: number;
  /** Demandes reçues sur 30 jours glissants. */
  received30: number;
  /** Jour de la dernière demande reçue. */
  last: string | null;
};

/** Demandes d'un jour, pour un métier, un code postal et une campagne. */
export type TowerRequestInput = {
  day: string;
  trade: string | null;
  postalCode: string | null;
  campaign: string | null;
  /** Demandes de particuliers. */
  count: number;
  /** Artisans sollicités par ces demandes. */
  artisans: number;
};

export type TowerCampaignInput = {
  id: string;
  code: string;
  name: string;
  channel: string;
  trade: string;
  sector: number;
  dailyBudget: number;
  status: AdCampaignStatus;
  link: string | null;
  notes: string | null;
  createdOn: string;
  /** Identifiant de la campagne chez la régie (relevé automatique, ADR 0424). */
  externalId: string | null;
  /** Dépenses relevées automatiquement chez la régie : rien à saisir à la main. */
  auto: boolean;
  /** Dépenses saisies ou relevées du mois. */
  days: readonly { day: string; spend: number; clicks: number | null }[];
  totalSpend: number;
  /** Projets arrivés par le lien dans le mois (demande envoyée ou non). */
  projects: number;
};

export type TowerInput = {
  /** Premier jour du mois (AAAA-MM-01). */
  month: string;
  /** AAAA-MM-JJ, heure de Paris. */
  today: string;
  defaultTarget: number;
  spendCap: number;
  requestCost: number;
  /** Réglage « priorité au moins servi ». */
  priority: boolean;
  /** Rayon des artisans locaux dans le classement, en km (0 : règle coupée). Défaut : 15. */
  localRadiusKm?: number;
  trades: readonly { code: string; label: string }[];
  artisans: readonly TowerArtisanInput[];
  requests: readonly TowerRequestInput[];
  campaigns: readonly TowerCampaignInput[];
};

export const TOWER_CELL_STATUSES = [
  "critique",
  "en_retard",
  "a_l_heure",
  "atteint",
  "vide",
] as const;
export type TowerCellStatus = (typeof TOWER_CELL_STATUSES)[number];

export type TowerArtisan = TowerArtisanInput & {
  /** Secteur principal : celui où sa zone pèse le plus. */
  sector: number;
  /** Présence par secteur, la plus forte d'abord (total 1). */
  sectors: readonly SectorShare[];
  /** Demandes reçues dans le mois, tous métiers confondus. */
  receivedTotal: number;
  progress: LeadProgress;
  /** Demandes attendues à date au rythme de l'objectif (l'objectif entier pour un mois terminé). */
  expected: number;
  /** Peut recevoir des demandes (ni en pause, ni absent, fiche visible). */
  reachable: boolean;
  /** Suivi par la tour : objectif du mois non nul et joignable. */
  tracked: boolean;
  /** En retard à date (mois en cours) ou objectif manqué (mois terminé). */
  late: boolean;
};

export type TowerCampaign = TowerCampaignInput & {
  /** Dépense du mois. */
  spend: number;
  clicks: number;
  /** Demandes envoyées à des artisans dans le mois, arrivées par cette campagne. */
  requests: number;
  /** Coût d'une demande (dépense ÷ demandes), null sans demande. */
  costPerRequest: number | null;
  /** Dernier jour saisi dans le mois. */
  lastDay: string | null;
};

export type TowerCell = {
  /** `<métier>:<secteur>`. */
  key: string;
  trade: string;
  sector: number;
  status: TowerCellStatus;
  /** Artisans de la case, le moins servi en premier. */
  artisans: TowerArtisan[];
  /** Artisans suivis (joignables, avec un objectif). */
  tracked: number;
  late: number;
  /** Artisans qui ne peuvent pas recevoir. */
  unreachable: number;
  /** Artisans de la case en équivalents : parts de métier et de secteur additionnées. */
  presence: number;
  /** Artisans visés dans la case (flotte cible, ADR 0425), null si la case n'en a pas. */
  fleetTarget: number | null;
  /** Parts d'objectif du mois (un artisan à deux métiers compte pour moitié). */
  due: number;
  /** Parts attendues à date. */
  expected: number;
  /** Demandes du métier reçues par les artisans de la case. */
  received: number;
  /** Demandes en retard à date (part de la case). */
  behind: number;
  /** Demandes qui manquent d'ici la fin du mois (part de la case). */
  remaining: number;
  /** Demandes de particuliers déposées dans la case. */
  requests: number;
  /** Artisans que la demande du mois peut nourrir, au rythme actuel (null avant le 7 du mois). */
  capacity: number | null;
  campaigns: TowerCampaign[];
  /** Budget par jour des campagnes actives. */
  dailyBudget: number;
  spend: number;
  /** Demandes arrivées par les campagnes de la case. */
  attributed: number;
  /** Coût observé d'une demande, null sans demande attribuée. */
  costPerRequest: number | null;
  /** Coût retenu pour le budget conseillé : observé s'il est fiable, sinon la référence. */
  cost: number;
  costObserved: boolean;
  /** Budget conseillé par jour d'ici la fin du mois (mois en cours), arrondi à l'euro. */
  advisedDaily: number;
  /** Le plafond par artisan limite le budget conseillé. */
  capped: boolean;
};

export const TOWER_ACTIONS = [
  "couper",
  "creer",
  "activer",
  "monter",
  "saisir",
  "baisser",
  "pause",
] as const;
export type TowerActionKind = (typeof TOWER_ACTIONS)[number];

export type TowerAction = {
  kind: TowerActionKind;
  /** Case concernée. */
  cell: string;
  trade: string;
  sector: number;
  /** Campagne concernée (saisir, couper). */
  campaign: string | null;
  /** Demandes en retard à date dans la case. */
  behind: number;
  /** Budget par jour actuel et conseillé (monter, baisser, creer, activer). */
  from: number;
  to: number;
};

export type TowerDay = {
  day: string;
  /** Mises en relation reçues, cumulées. */
  received: number;
  /** Mises en relation attendues, cumulées. */
  expected: number;
  /** Dépense du jour. */
  spend: number;
};

export type Tower = {
  month: string;
  today: string;
  /** Mois terminé. */
  closed: boolean;
  daysLeft: number;
  priority: boolean;
  /** Rayon des artisans locaux dans le classement, en km (0 : règle coupée). */
  localRadiusKm: number;
  spendCap: number;
  requestCost: number;
  sectors: { number: number; name: string }[];
  trades: { code: string; label: string }[];
  cells: TowerCell[];
  /** Tous les artisans, le moins servi en premier (les artisans suivis d'abord). */
  artisans: TowerArtisan[];
  actions: TowerAction[];
  days: TowerDay[];
  campaigns: TowerCampaign[];
  totals: {
    /** Artisans validés avec un objectif. */
    followed: number;
    tracked: number;
    onTime: number;
    late: number;
    unreachable: number;
    trial: number;
    due: number;
    expected: number;
    received: number;
    /** Demandes de particuliers du mois. */
    requests: number;
    /** Artisans sollicités par demande, en moyenne (null sans demande). */
    artisansPerRequest: number | null;
    spend: number;
    /** Plafond du mois : plafond par artisan × artisans suivis. */
    cap: number;
    attributed: number;
    costPerRequest: number | null;
    cellsLate: number;
    cellsWithoutCampaign: number;
    advisedDaily: number;
    dailyBudget: number;
  };
};

const DAY_MS = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const round1 = (value: number) => Math.round(value * 10) / 10;

function nextMonth(month: string): string {
  const d = new Date(ms(month));
  d.setUTCMonth(d.getUTCMonth() + 1);
  return iso(d.getTime());
}

export const towerCellKey = (trade: string, sector: number) => `${trade}:${sector}`;

/** Nom d'un secteur (« Autres » pour OTHER_SECTOR : le libellé est donné par l'écran). */
export function towerSectors(used: ReadonlySet<number>): { number: number; name: string }[] {
  const sectors = COMMERCIAL_SECTORS.map((s) => ({ number: s.number, name: s.name }));
  return used.has(OTHER_SECTOR) ? [...sectors, { number: OTHER_SECTOR, name: "" }] : sectors;
}

/** Le moins servi en premier : suivis, en retard, puis écart au rythme attendu et demandes reçues. */
function byLeastServed(a: TowerArtisan, b: TowerArtisan): number {
  return (
    Number(b.tracked) - Number(a.tracked) ||
    Number(b.late) - Number(a.late) ||
    a.receivedTotal - a.expected - (b.receivedTotal - b.expected) ||
    a.receivedTotal - b.receivedTotal ||
    a.name.localeCompare(b.name, "fr")
  );
}

/**
 * État d'une case, en équivalents d'artisans (un artisan pèse sa part du secteur, ADR 0425) : les
 * artisans de passage, qui ne couvrent qu'un bout du secteur, ne font pas basculer la case. Elle
 * est en retard dès que l'équivalent d'un demi-artisan, et d'au moins un dixième de ses artisans
 * suivis, est en retard.
 */
function cellStatus(cell: { tracked: number; late: number; reached: number }): TowerCellStatus {
  if (cell.tracked <= 0) return "vide";
  if (cell.late < Math.max(TOWER.lateTolerance, cell.tracked * TOWER.lateShare)) {
    return cell.reached > cell.tracked - TOWER.lateTolerance ? "atteint" : "a_l_heure";
  }
  return cell.late * 2 >= cell.tracked ? "critique" : "en_retard";
}

/**
 * Budget conseillé par jour pour une case, d'ici la fin du mois : ce qu'il faut acheter pour
 * combler ce qui manque, sans dépasser le plafond par artisan. Arrondi à l'euro supérieur.
 */
export function advisedDailyBudget(input: {
  /** Demandes qui manquent d'ici la fin du mois. */
  remaining: number;
  /** Coût d'une demande. */
  cost: number;
  /** Artisans suivis de la case. */
  tracked: number;
  /** Dépense du mois. */
  spend: number;
  spendCap: number;
  daysLeft: number;
}): { daily: number; capped: boolean } {
  if (input.remaining <= 0 || input.daysLeft <= 0 || input.tracked <= 0) {
    return { daily: 0, capped: false };
  }
  const needed = (input.remaining / TOWER.artisansPerRequest) * input.cost;
  const room = Math.max(0, input.spendCap * input.tracked - input.spend);
  const capped = needed > room;
  const daily = Math.min(needed, room) / input.daysLeft;
  return { daily: Math.ceil(daily / 100) * 100, capped };
}

/** Tour de contrôle du mois. */
export function buildTower(input: TowerInput): Tower {
  const month = `${input.month.slice(0, 7)}-01`;
  const end = nextMonth(month);
  const closed = ms(end) <= ms(input.today);
  const lastDay = closed ? iso(ms(end) - DAY_MS) : input.today;
  const daysLeft = closed ? 0 : Math.round((ms(end) - ms(input.today)) / DAY_MS);
  const dayOfMonth = Math.round((ms(lastDay) - ms(month)) / DAY_MS) + 1;
  const daysInMonth = Math.round((ms(end) - ms(month)) / DAY_MS);

  // Artisans : avancement du mois et présence par secteur.
  const artisans: TowerArtisan[] = input.artisans.map((a) => {
    const receivedTotal = sum(Object.values(a.received));
    const progress = leadProgress({
      month,
      today: input.today,
      validatedOn: a.validatedOn,
      target: a.target,
      received: receivedTotal,
    });
    const reachable = !a.paused && !a.absent && a.visible;
    // Même rythme que leadProgress, y compris pour un artisan qui a déjà atteint son objectif.
    const from = Math.max(ms(month), ms(a.validatedOn));
    const elapsed = Math.min(ms(end) - from, Math.max(0, ms(input.today) + DAY_MS - from));
    const expected =
      progress.target === null
        ? 0
        : closed
          ? progress.target
          : Math.floor((progress.target * elapsed) / (ms(end) - from));
    const sectors = sectorShares(a.zone, a.postalCode);
    return {
      ...a,
      sector: sectors[0]?.sector ?? OTHER_SECTOR,
      sectors,
      receivedTotal,
      progress,
      expected,
      reachable,
      tracked: reachable && progress.target !== null,
      late: reachable && (progress.status === "en_retard" || progress.status === "manque"),
    };
  });

  // Campagnes : dépense et demandes du mois.
  const requestsByCampaign = new Map<string, number>();
  for (const r of input.requests) {
    if (r.campaign) {
      requestsByCampaign.set(r.campaign, (requestsByCampaign.get(r.campaign) ?? 0) + r.count);
    }
  }
  const campaigns: TowerCampaign[] = input.campaigns.map((c) => {
    const spend = sum(c.days.map((d) => d.spend));
    const requests = requestsByCampaign.get(c.id) ?? 0;
    return {
      ...c,
      spend,
      clicks: sum(c.days.map((d) => d.clicks ?? 0)),
      requests,
      costPerRequest: requests > 0 ? Math.round(spend / requests) : null,
      lastDay: c.days.at(-1)?.day ?? null,
    };
  });

  // Cases : tous les métiers × tous les secteurs utilisés.
  const usedSectors = new Set<number>(COMMERCIAL_SECTORS.map((s) => s.number));
  for (const a of artisans) for (const s of a.sectors) usedSectors.add(s.sector);
  for (const c of campaigns) usedSectors.add(c.sector);
  for (const r of input.requests) if (r.trade) usedSectors.add(sectorOfPostalCode(r.postalCode));
  const sectors = towerSectors(usedSectors);
  const tradeCodes = new Set(input.trades.map((t) => t.code));

  const cells: TowerCell[] = [];
  for (const trade of input.trades) {
    for (const sector of sectors) {
      // Présence de l'artisan dans ce secteur (ADR 0425).
      const inSector = (a: TowerArtisan) =>
        a.sectors.find((s) => s.sector === sector.number)?.share ?? 0;
      const members = artisans
        .filter((a) => inSector(a) > 0 && a.trades.includes(trade.code))
        .sort(byLeastServed);
      // Part d'un artisan dans la case : une part égale par métier connu, au prorata du secteur.
      const share = (a: TowerArtisan) =>
        inSector(a) / Math.max(1, a.trades.filter((code) => tradeCodes.has(code)).length);
      const tracked = members.filter((a) => a.tracked);
      const late = tracked.filter((a) => a.late).length;
      const due = sum(tracked.map((a) => (a.progress.target ?? 0) * share(a)));
      const expected = sum(tracked.map((a) => a.expected * share(a)));
      const behind = sum(tracked.map((a) => Math.max(0, a.expected - a.receivedTotal) * share(a)));
      const remaining = closed ? 0 : sum(tracked.map((a) => a.progress.missing * share(a)));
      const received = round1(sum(members.map((a) => (a.received[trade.code] ?? 0) * inSector(a))));
      const cellRequests = sum(
        input.requests
          .filter(
            (r) => r.trade === trade.code && sectorOfPostalCode(r.postalCode) === sector.number,
          )
          .map((r) => r.count),
      );
      const cellCampaigns = campaigns.filter(
        (c) => c.trade === trade.code && c.sector === sector.number,
      );
      const spend = sum(cellCampaigns.map((c) => c.spend));
      const attributed = sum(cellCampaigns.map((c) => c.requests));
      const costPerRequest = attributed > 0 ? Math.round(spend / attributed) : null;
      const costObserved = costPerRequest !== null && attributed >= TOWER.minRequestsForCost;
      const cost = costObserved ? costPerRequest : input.requestCost;
      const advised = advisedDailyBudget({
        remaining,
        cost,
        tracked: sum(tracked.map(inSector)),
        spend,
        spendCap: input.spendCap,
        daysLeft,
      });
      cells.push({
        key: towerCellKey(trade.code, sector.number),
        trade: trade.code,
        sector: sector.number,
        status: cellStatus({
          tracked: sum(tracked.map(inSector)),
          late: sum(tracked.filter((a) => a.late).map(inSector)),
          reached: sum(tracked.filter((a) => a.progress.status === "atteint").map(inSector)),
        }),
        artisans: members,
        tracked: tracked.length,
        late,
        unreachable: members.filter((a) => !a.reachable).length,
        presence: round1(sum(members.map(share))),
        fleetTarget: FLEET_TARGET[trade.code]?.[sector.number] ?? null,
        due: round1(due),
        expected: round1(expected),
        received,
        behind: round1(behind),
        remaining: round1(remaining),
        requests: cellRequests,
        capacity:
          dayOfMonth >= 7
            ? Math.floor(
                ((cellRequests / dayOfMonth) * daysInMonth * TOWER.artisansPerRequest) /
                  Math.max(1, input.defaultTarget),
              )
            : null,
        campaigns: cellCampaigns,
        dailyBudget: sum(
          cellCampaigns.filter((c) => c.status === "active").map((c) => c.dailyBudget),
        ),
        spend,
        attributed,
        costPerRequest,
        cost,
        costObserved,
        advisedDaily: advised.daily,
        capped: advised.capped,
      });
    }
  }

  // Actions du jour (mois en cours seulement).
  const actions: TowerAction[] = [];
  if (!closed) {
    const yesterday = iso(ms(input.today) - DAY_MS);
    for (const cell of cells) {
      const base = { cell: cell.key, trade: cell.trade, sector: cell.sector, behind: cell.behind };
      const active = cell.campaigns.filter((c) => c.status === "active");
      const open = cell.campaigns.filter((c) => c.status !== "terminee");
      const budgets = { from: cell.dailyBudget, to: cell.advisedDaily };
      for (const c of active) {
        if (c.costPerRequest !== null && c.requests >= TOWER.minRequestsForCost) {
          if (c.costPerRequest > TOWER.maxRequestCost) {
            actions.push({ kind: "couper", ...base, campaign: c.id, from: c.dailyBudget, to: 0 });
          }
        }
        const entered = c.days.some((d) => d.day === yesterday);
        const due = ms(c.createdOn) <= ms(yesterday) && ms(yesterday) >= ms(month);
        // Campagne relevée automatiquement : sa dépense arrive seule.
        if (!c.auto && !entered && due) {
          actions.push({ kind: "saisir", ...base, campaign: c.id, from: 0, to: 0 });
        }
      }
      if (cell.tracked === 0) continue;
      if (cell.remaining > 0 && cell.advisedDaily > 0) {
        if (open.length === 0) {
          if (cell.late > 0) actions.push({ kind: "creer", ...base, campaign: null, ...budgets });
        } else if (active.length === 0) {
          if (cell.late > 0) actions.push({ kind: "activer", ...base, campaign: null, ...budgets });
        } else if (
          cell.late > 0 &&
          cell.advisedDaily > cell.dailyBudget * (1 + TOWER.budgetTolerance)
        ) {
          actions.push({ kind: "monter", ...base, campaign: null, ...budgets });
        } else if (
          cell.late === 0 &&
          cell.advisedDaily < cell.dailyBudget * (1 - TOWER.budgetTolerance)
        ) {
          actions.push({ kind: "baisser", ...base, campaign: null, ...budgets });
        }
      } else if (active.length > 0 && cell.remaining <= 0) {
        actions.push({ kind: "pause", ...base, campaign: null, from: cell.dailyBudget, to: 0 });
      }
    }
    const order = (a: TowerAction) => TOWER_ACTIONS.indexOf(a.kind);
    actions.sort((a, b) => order(a) - order(b) || b.behind - a.behind || b.to - a.to);
  }

  // Courbe du mois : mises en relation reçues et attendues, cumulées, et dépense par jour.
  const receivedByDay = new Map<string, number>();
  for (const r of input.requests) {
    receivedByDay.set(r.day, (receivedByDay.get(r.day) ?? 0) + r.artisans);
  }
  const spendByDay = new Map<string, number>();
  for (const c of campaigns) {
    for (const d of c.days) spendByDay.set(d.day, (spendByDay.get(d.day) ?? 0) + d.spend);
  }
  const trackedArtisans = artisans.filter((a) => a.tracked);
  const days: TowerDay[] = [];
  let cumulated = 0;
  for (let i = 0; i < dayOfMonth; i += 1) {
    const day = iso(ms(month) + i * DAY_MS);
    cumulated += receivedByDay.get(day) ?? 0;
    // Rythme attendu, sans arrondi : de la validation (ou du 1er) à ce jour inclus.
    const expected = sum(
      trackedArtisans.map((a) => {
        const from = Math.max(ms(month), ms(a.validatedOn));
        const elapsed = Math.min(ms(end) - from, Math.max(0, ms(day) + DAY_MS - from));
        return ((a.progress.target ?? 0) * elapsed) / (ms(end) - from);
      }),
    );
    days.push({
      day,
      received: cumulated,
      expected: round1(expected),
      spend: spendByDay.get(day) ?? 0,
    });
  }

  const requests = sum(input.requests.map((r) => r.count));
  const contacted = sum(input.requests.map((r) => r.artisans));
  const spend = sum(campaigns.map((c) => c.spend));
  const attributed = sum(campaigns.map((c) => c.requests));
  const withTrackedArtisans = cells.filter((c) => c.tracked > 0);
  return {
    month,
    today: input.today,
    closed,
    daysLeft,
    priority: input.priority,
    localRadiusKm: input.localRadiusKm ?? LOCAL_RADIUS_KM,
    spendCap: input.spendCap,
    requestCost: input.requestCost,
    sectors,
    trades: [...input.trades],
    cells,
    artisans: [...artisans].sort(byLeastServed),
    actions,
    days,
    campaigns,
    totals: {
      followed: artisans.filter((a) => a.progress.target !== null).length,
      tracked: trackedArtisans.length,
      onTime: trackedArtisans.filter((a) => !a.late).length,
      late: trackedArtisans.filter((a) => a.late).length,
      unreachable: artisans.filter((a) => a.progress.target !== null && !a.reachable).length,
      trial: trackedArtisans.filter((a) => a.trial).length,
      due: sum(trackedArtisans.map((a) => a.progress.target ?? 0)),
      expected: sum(trackedArtisans.map((a) => a.expected)),
      received: sum(trackedArtisans.map((a) => a.receivedTotal)),
      requests,
      artisansPerRequest: requests > 0 ? round1(contacted / requests) : null,
      spend,
      cap: input.spendCap * trackedArtisans.length,
      attributed,
      costPerRequest: attributed > 0 ? Math.round(spend / attributed) : null,
      cellsLate: withTrackedArtisans.filter(
        (c) => c.status === "critique" || c.status === "en_retard",
      ).length,
      cellsWithoutCampaign: withTrackedArtisans.filter(
        (c) => c.late > 0 && !c.campaigns.some((x) => x.status === "active"),
      ).length,
      advisedDaily: sum(cells.map((c) => c.advisedDaily)),
      dailyBudget: sum(cells.map((c) => c.dailyBudget)),
    },
  };
}
