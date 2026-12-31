"use client";

import type { ConnectBalance } from "@menao/core";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useProSpace } from "@/components/pro/app/space-context";
import { createClient } from "@/lib/supabase/client";
import { BALANCE_STALE_MS, balanceKey, fetchBalancePage } from "./balance-data";

/**
 * Solde Stripe du patron (F-498) : la carte d'Argent et la page lisent la même chose, gardée une
 * minute et relue au retour sur l'onglet. Rien n'est demandé tant que le paiement en ligne n'est
 * pas ouvert.
 */
export function useBalance() {
  const { artisanId, teamPosition, paymentsMissing } = useProSpace();
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const enabled = teamPosition === "patron" && !paymentsMissing;
  const query = useInfiniteQuery({
    queryKey: balanceKey(artisanId),
    queryFn: ({ pageParam }) => fetchBalancePage(supabase, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: BALANCE_STALE_MS,
    enabled,
  });
  const pages = query.data?.pages ?? [];
  const seen = new Set<string>();
  return {
    enabled,
    supabase,
    query,
    /** `undefined` : pas encore lu ; `null` : pas de compte de paiement. */
    balance: pages[0]?.balance as ConnectBalance | null | undefined,
    payouts: pages
      .flatMap((page) => page.payouts)
      .filter((payout) => !seen.has(payout.id) && seen.add(payout.id)),
    refresh: () => queryClient.invalidateQueries({ queryKey: balanceKey(artisanId) }),
  };
}
