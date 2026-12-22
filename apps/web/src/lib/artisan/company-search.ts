import {
  COMPANY_SEARCH_BACKUP_FUNCTION,
  createCompanySearch,
  type CompanySuggestion,
} from "@menao/validation";
import { createClient } from "@/lib/supabase/client";

export type { CompanySuggestion };

/**
 * Recherche de l'entreprise dans l'Annuaire des entreprises (ADR 0110), appelée depuis le
 * navigateur ; si l'annuaire ne répond pas, la même recherche passe par l'INSEE (ADR 0523).
 */
export const searchCompanies = createCompanySearch({
  annuaire: (url, signal) => fetch(url, { signal }),
  backup: async (q, signal) => {
    const { data, error } = await createClient().functions.invoke(COMPANY_SEARCH_BACKUP_FUNCTION, {
      method: "POST",
      body: { q },
      signal,
    });
    return error ? null : (data as unknown);
  },
});
