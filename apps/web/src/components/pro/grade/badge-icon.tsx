import { RealObject, type ObjectName } from "@/components/objects/objects";

/**
 * Objet de chaque badge du référentiel (F-354, ADR 0536) : le réveil de « Toujours à l'heure », la
 * balayette du « Pro du nettoyage », les gants coulés en argent et en or… Badge inconnu : l'étoile.
 */
const BADGE_OBJECTS: Record<string, ObjectName> = {
  artisan_exceptionnel: "cocarde",
  toujours_a_l_heure: "reveil",
  maitre_des_finitions: "pinceau",
  expert_de_la_photo: "appareil",
  pro_du_nettoyage: "balayette",
  artisan_applique: "plume",
  artisan_attentionne: "cafe",
  main_d_argent: "gant_argent",
  main_d_or: "gant_or",
};

/** Badge MENAO : l'objet en couleur une fois obtenu, pâle et gris tant qu'il est à obtenir. */
export function BadgeIcon({
  code,
  unlocked,
  className = "size-14",
}: {
  code: string;
  unlocked: boolean;
  className?: string;
}) {
  return (
    <RealObject
      name={BADGE_OBJECTS[code] ?? "etoile"}
      className={`${className} ${unlocked ? "" : "opacity-45 grayscale"}`}
    />
  );
}
