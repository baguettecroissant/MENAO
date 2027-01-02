"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { fetchArchivedInvoices } from "@/lib/artisan/archived-invoices";
import { archivedInvoicesKey } from "@/lib/artisan/data-import";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../app/space-context";

/** Factures d'avant MENAO : elles ne changent qu'avec une reprise. */
export function useArchivedInvoices() {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  return useQuery({
    queryKey: archivedInvoicesKey(artisanId),
    queryFn: () => fetchArchivedInvoices(supabase),
    staleTime: Infinity,
  });
}
