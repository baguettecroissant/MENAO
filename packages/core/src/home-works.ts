/**
 * Travaux réalisés dans « Mon logement » (F-269, ADR 0465, points 113 et P2-55 du test de A à Z) :
 * les chantiers réceptionnés du particulier, du plus récent au plus ancien, avec l'artisan,
 * l'adresse du chantier et les garanties encore en cours. Aucun nouveau calcul : les échéances
 * viennent de `warranties` (réception, ADR 0041).
 * TODO(legal) : garanties applicables selon la nature des travaux (même réserve que `WARRANTY_YEARS`).
 */
import { parisToday } from "./project";
import { warranties, type Warranty } from "./reception";

export type HomeWorkChantier = {
  chantier_id: string;
  title: string;
  status: string;
  artisan_name: string | null;
  adresse: string | null;
  code_postal: string | null;
  ville_nom: string | null;
  received_at: string | null;
};

export type HomeWork = {
  chantierId: string;
  title: string;
  artisanName: string | null;
  /** Adresse du chantier (peut différer de celle du logement décrit). */
  address: string | null;
  /** Date de réception (AAAA-MM-JJ, heure de Paris). */
  receivedOn: string;
  /** Garanties encore en cours à `today`, de la plus courte à la plus longue. */
  warranties: { kind: Warranty; until: string }[];
};

/** Adresse du chantier, sans répéter le code postal ou la ville déjà écrits dans la rue. */
export function chantierAddressLine(c: {
  adresse: string | null;
  code_postal: string | null;
  ville_nom: string | null;
}): string | null {
  const street = c.adresse?.trim() ?? "";
  const city = [c.code_postal?.trim(), c.ville_nom?.trim()].filter(Boolean).join(" ");
  if (!street) return city || null;
  const lower = street.toLowerCase();
  const known =
    (c.code_postal?.trim() && lower.includes(c.code_postal.trim())) ||
    (c.ville_nom?.trim() && lower.includes(c.ville_nom.trim().toLowerCase()));
  return known || !city ? street : `${street}, ${city}`;
}

/** Chantiers réceptionnés (hors annulés), avec leurs garanties en cours, les plus récents d'abord. */
export function homeWorks(
  chantiers: readonly HomeWorkChantier[],
  today: string = parisToday(),
): HomeWork[] {
  return chantiers
    .flatMap((c) => (c.received_at && c.status !== "annule" ? [{ ...c, at: c.received_at }] : []))
    .map((c) => {
      const receivedOn = parisToday(new Date(c.at));
      return {
        chantierId: c.chantier_id,
        title: c.title,
        artisanName: c.artisan_name?.trim() || null,
        address: chantierAddressLine(c),
        receivedOn,
        warranties: warranties(receivedOn, today)
          .filter((w) => w.active)
          .map(({ kind, until }) => ({ kind, until })),
      };
    })
    .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn));
}
