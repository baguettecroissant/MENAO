"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageLoading } from "@/components/page-loading";
import { BalanceFrame, BalancePage } from "@/components/pro/live/balance/balance-page";
import { Alert, Button, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  fetchPayoutAlerts,
  payoutAlertsKey,
  savePayoutAlerts,
  savePayoutInterval,
  sendPayout,
} from "@/lib/artisan/balance-data";
import { settingsHref } from "@/lib/artisan/settings-paths";
import { useBalance } from "@/lib/artisan/use-balance";
import { useProSpace } from "../space-context";

const t = fr.proLive.balance;

/** « Mon solde » (F-498, ADR 0658) : le responsable de l'entreprise seulement. */
export function BalanceScreen() {
  const { artisanId, teamPosition } = useProSpace();
  const { enabled, supabase, query, balance, payouts, refresh } = useBalance();
  const queryClient = useQueryClient();
  const alertsKey = payoutAlertsKey(artisanId);
  const { data: alerts = true } = useQuery({
    queryKey: alertsKey,
    queryFn: () => fetchPayoutAlerts(supabase),
    enabled,
  });

  if (teamPosition !== "patron") {
    return (
      <BalanceFrame>
        <Alert tone="info">{t.ownerOnly}</Alert>
      </BalanceFrame>
    );
  }
  if (!enabled || balance === null) {
    return (
      <BalanceFrame>
        <div className="flex flex-col items-start gap-4">
          <p>{t.noAccount}</p>
          <ButtonLink href={settingsHref("paiements")} block={false}>
            {t.activate}
          </ButtonLink>
        </div>
      </BalanceFrame>
    );
  }
  if (balance === undefined) {
    if (!query.isError) return <PageLoading />;
    return (
      <BalanceFrame>
        <div className="flex flex-col items-start gap-3">
          <Alert tone="error">{t.unreadable}</Alert>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            block={false}
            onClick={() => void query.refetch()}
          >
            {fr.pro.lists.retry}
          </Button>
        </div>
      </BalanceFrame>
    );
  }
  return (
    <BalancePage
      balance={balance}
      payouts={payouts}
      onOlder={query.hasNextPage ? () => void query.fetchNextPage() : undefined}
      loadingOlder={query.isFetchingNextPage}
      alerts={alerts}
      onAlerts={async (next) => {
        // L'interrupteur bouge tout de suite, et revient si rien n'a été enregistré.
        queryClient.setQueryData(alertsKey, next);
        if (!(await savePayoutAlerts(supabase, next))) queryClient.setQueryData(alertsKey, !next);
      }}
      actions={{
        send: async (amountCents, key) => {
          const result = await sendPayout(supabase, amountCents, key);
          if (!("error" in result) || result.error === "changed") await refresh();
          return result;
        },
        saveInterval: async (interval) => {
          const result = await savePayoutInterval(supabase, interval);
          if (!("error" in result)) await refresh();
          return result;
        },
      }}
    />
  );
}
