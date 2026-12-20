import { experienceYearsOf, parisToday, standOut, type DiplomeMetier } from "@menao/core";
import { fr } from "@/i18n/fr";
import { isOpenRange, jobRangeLabel } from "./job-range";

/**
 * Bloc « Pour vous démarquer » de l'écran du dossier (lot 81, ADR 0391), comme sur le site :
 * les points viennent de `standOut` (packages/core), l'aperçu de la fiche de ce qui est rempli.
 */
export type StandOutView = {
  summary: ReturnType<typeof standOut>;
  photoCount: number;
  certificationCount: number;
  /** Taille de chantiers réglée (« De 1 000 € à sans limite ») ; null : toutes les tailles. */
  budgetLabel: string | null;
  preview: {
    name: string;
    subtitle: string;
    imageUrl: string | null;
    diplomaLabel: string | null;
    certificationLabel: string | null;
    specialitesCount: number;
    photoUrls: string[];
    presentation: string | null;
  };
};

type CertificationType = keyof typeof fr.proTrades.certTypes;

export function standOutView(
  input: {
    avatarPath: string | null;
    photoPaths: string[];
    diploma: DiplomeMetier | null;
    experienceYears: number | null;
    dateCreation: string | null;
    workTypeCount: number;
    certificationTypes: string[];
    rge: boolean;
    /** Taille de chantiers (F-334) ; jobMaxCents null : sans limite. */
    jobMinCents: number;
    jobMaxCents: number | null;
    name: string;
    tradeLabels: string[];
    city: string | null;
    presentation: string;
  },
  urlOf: (bucket: "avatars" | "portfolio", path: string) => string,
  today: string = parisToday(),
): StandOutView {
  const summary = standOut({
    hasAvatar: input.avatarPath !== null,
    photoCount: input.photoPaths.length,
    diploma: input.diploma !== null,
    experienceYears: experienceYearsOf(input.experienceYears, input.dateCreation, today),
    workTypeCount: input.workTypeCount,
    certificationCount: input.certificationTypes.length,
    rge: input.rge,
  });
  const firstCertification = input.certificationTypes[0] as CertificationType | undefined;
  return {
    summary,
    photoCount: input.photoPaths.length,
    certificationCount: input.certificationTypes.length,
    budgetLabel: isOpenRange({ minCents: input.jobMinCents, maxCents: input.jobMaxCents })
      ? null
      : jobRangeLabel({ minCents: input.jobMinCents, maxCents: input.jobMaxCents }),
    preview: {
      name: input.name,
      subtitle: [input.tradeLabels.slice(0, 2).join(", "), input.city].filter(Boolean).join(" · "),
      imageUrl: input.avatarPath ? urlOf("avatars", input.avatarPath) : null,
      diplomaLabel: input.diploma ? fr.diplomesMetier[input.diploma] : null,
      certificationLabel: firstCertification
        ? (fr.proTrades.certTypes[firstCertification] ?? null)
        : input.rge
          ? fr.proTrades.certTypes.rge
          : null,
      specialitesCount: input.workTypeCount,
      photoUrls: input.photoPaths.slice(0, 3).map((path) => urlOf("portfolio", path)),
      presentation: input.presentation.trim() || null,
    },
  };
}
