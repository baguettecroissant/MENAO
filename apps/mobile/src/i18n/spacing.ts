import { frenchSpacing } from "@menao/core";

/**
 * Pose les espaces insécables du français dans un groupe de textes, phrases composées comprises.
 * Un téléphone coupe les lignes court : sans elles, un « ? » ou un guillemet se retrouve seul au
 * début de la ligne suivante.
 */
export function withFrenchSpacing<T>(value: T): T {
  if (typeof value === "string") return frenchSpacing(value) as T;
  if (typeof value === "function") {
    return ((...args: unknown[]) => withFrenchSpacing<unknown>(value(...args))) as T;
  }
  if (Array.isArray(value)) return value.map((item) => withFrenchSpacing<unknown>(item)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, withFrenchSpacing<unknown>(item)]),
    ) as T;
  }
  return value;
}
