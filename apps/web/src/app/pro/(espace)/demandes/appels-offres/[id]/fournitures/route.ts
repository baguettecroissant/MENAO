import { purchasesResponse } from "@/lib/artisan/purchases";

/** Fournitures à commander d'un appel d'offres (F-421, ADR 0589), en données : le tiroir les met en forme. */
export const GET = (_request: Request, { params }: { params: Promise<{ id: string }> }) =>
  purchasesResponse("tender", params);
