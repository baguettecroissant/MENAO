import { z } from "zod";

/** Page profil d'un commercial (F-445), réponse de `commercial_card`. Null : pas de page. */
const commercialCardSchema = z.object({
  code: z.string().regex(/^[a-z0-9-]{3,32}$/),
  nom: z.string().min(1),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
});

export type CommercialCard = {
  code: string;
  nom: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
};

export function parseCommercialCard(data: unknown): CommercialCard | null {
  const parsed = commercialCardSchema.safeParse(data);
  if (!parsed.success) return null;
  const { first_name, last_name, ...card } = parsed.data;
  // Profil sans prénom ni nom : le nom de la fiche, en entier.
  const split = first_name && last_name;
  return {
    ...card,
    firstName: split ? first_name : card.nom,
    lastName: split ? last_name : "",
  };
}
