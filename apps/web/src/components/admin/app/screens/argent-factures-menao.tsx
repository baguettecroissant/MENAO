"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminSectionHeader } from "@/components/admin/admin-tabs";
import { FilterChips, listHref } from "@/components/admin/list-controls";
import { SummaryTile, SummaryTiles } from "@/components/admin/money";
import { PageLoading } from "@/components/page-loading";
import { Alert, Button, Card, Select, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  menaoInvoicePdfUrl,
  refuseMenaoInvoice,
  retryMenaoInvoice,
} from "@/lib/admin/einvoice-actions";
import { formatDay } from "@/lib/format";
import { ADMIN_KEY } from "@/lib/admin/queries";
import { useAdminView } from "../use-admin-view";

/**
 * Factures de MENAO lui-même en facture électronique (lot 123, lot F, F-319, ADR 0507, maquette
 * P123Menao) : celles que Menao France envoie (factures et avoirs Stripe) et celles qu'elle reçoit
 * de ses fournisseurs français, mois par mois, avec l'export pour le comptable.
 */

const t = fr.admin.menaoInvoices;
const PATH = "/admin/abonnements/factures";
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const monthLabel = (month: string) =>
  new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

const STATE_TONES: Record<string, "success" | "primary" | "neutral" | "danger" | "warning"> = {
  a_envoyer: "neutral",
  sans_plateforme: "neutral",
  en_correction: "warning",
  deposee: "primary",
  recue: "primary",
  prise_en_charge: "success",
  approuvee: "success",
  litige: "warning",
  suspendue: "warning",
  refusee: "danger",
  rejetee: "danger",
  encaissee: "success",
};

export function MenaoInvoicesScreen() {
  const router = useRouter();
  const { data, isPlaceholderData } = useAdminView("abonnements-factures");
  if (data === undefined) return <PageLoading inMain />;
  const { view, month, months, open, account, tiles, sent, received } = data;
  const href = (next: { vue?: string; mois?: string }) =>
    listHref(PATH, {
      vue: (next.vue ?? view) === "envoyees" ? null : (next.vue ?? view),
      mois: next.mois ?? month,
    });

  return (
    <div className="flex flex-col gap-6">
      <AdminSectionHeader
        set="subscriptions"
        current="menaoInvoices"
        title={t.title}
        aside={
          <a
            href={`${PATH}/export?mois=${month}`}
            download
            className="inline-flex min-h-touch items-center rounded-full border border-border bg-surface px-4 text-[0.9375rem] font-medium"
          >
            {t.export}
          </a>
        }
      />
      {!open && <Alert tone="info">{t.closed}</Alert>}
      <p className="text-sm text-muted-foreground">
        {account?.company_name ? t.account(account.company_name) : t.noAccount}
        {account?.last_sync_at ? ` · ${t.lastSync(formatDay(account.last_sync_at))}` : ""}
      </p>
      {account?.last_error && <Alert tone="error">{t.syncError(account.last_error)}</Alert>}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <FilterChips
          label={t.title}
          items={(["envoyees", "recues"] as const).map((key) => ({
            key,
            href: href({ vue: key }),
            label: t.views[key],
            active: view === key,
          }))}
        />
        <label className="flex flex-col gap-1 text-sm sm:w-56">
          <span className="text-muted-foreground">{t.month}</span>
          <Select
            value={month}
            onChange={(e) => router.push(href({ mois: e.target.value }))}
            aria-label={t.month}
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {view === "envoyees" ? (
        <>
          <SummaryTiles label={t.title}>
            <SummaryTile label={t.tiles.sent} value={String(tiles.sent)} />
            <SummaryTile label={t.tiles.cashed} value={String(tiles.cashed)} />
            <SummaryTile label={t.tiles.noPlatform} value={String(tiles.noPlatform)} />
            <SummaryTile
              label={t.tiles.toFix}
              value={String(tiles.toFix)}
              tone={tiles.toFix > 0 ? "warning" : "default"}
            />
          </SummaryTiles>
          <Card className={`flex flex-col gap-3 ${isPlaceholderData ? "opacity-60" : ""}`}>
            {sent.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.sentEmpty}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="admin-table w-full min-w-[44rem] text-left text-sm">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-normal">
                        {t.columns.client}
                      </th>
                      <th scope="col" className="py-2 pr-4 font-normal">
                        {t.columns.number}
                      </th>
                      <th scope="col" className="py-2 pr-4 font-normal">
                        {t.columns.date}
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-normal">
                        {t.columns.amount}
                      </th>
                      <th scope="col" className="py-2 font-normal">
                        {t.columns.state}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {sent.map((row) => (
                      <tr key={row.id} className="border-t border-border align-top">
                        <td className="py-3 pr-4">
                          {row.artisan_id ? (
                            <Link
                              href={`/admin/artisans/${row.artisan_id}` as Route}
                              className="font-medium text-primary underline-offset-2 hover:underline"
                            >
                              {row.client ?? t.noArtisan}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">{t.noArtisan}</span>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          {row.numero}
                          {row.avoir && (
                            <span className="ml-2 text-xs text-muted-foreground">
                              {t.creditNote}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4">{formatDay(row.issued_on)}</td>
                        <td className="py-3 pr-4 text-right">
                          {euros.format((row.avoir ? -1 : 1) * (row.total_ttc_cents / 100))}
                        </td>
                        <td className="py-3">
                          <StatusBadge tone={STATE_TONES[row.state] ?? "neutral"}>
                            {t.states[row.state] ?? row.state}
                          </StatusBadge>
                          {row.last_error && (
                            <span className="mt-1 block text-xs text-muted-foreground">
                              {fr.admin.einvoices.emissions.errors[row.last_error] ??
                                row.last_error}
                            </span>
                          )}
                          {row.retryable && <Retry id={row.id} />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="max-w-3xl text-sm text-muted-foreground">{t.sentHelp}</p>
          </Card>
        </>
      ) : (
        <Card className={`flex flex-col gap-3 ${isPlaceholderData ? "opacity-60" : ""}`}>
          {received.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.receivedEmpty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="admin-table w-full min-w-[44rem] text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-normal">
                      {t.columns.supplier}
                    </th>
                    <th scope="col" className="py-2 pr-4 font-normal">
                      {t.columns.number}
                    </th>
                    <th scope="col" className="py-2 pr-4 font-normal">
                      {t.columns.date}
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-normal">
                      {t.columns.amount}
                    </th>
                    <th scope="col" className="py-2 font-normal">
                      {t.columns.state}
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {received.map((row) => (
                    <tr key={row.id} className="border-t border-border align-top">
                      <td className="py-3 pr-4 font-medium">{row.supplier_name}</td>
                      <td className="py-3 pr-4">
                        {row.numero}
                        {row.is_credit_note && (
                          <span className="ml-2 text-xs text-muted-foreground">{t.creditNote}</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">{formatDay(row.issued_on)}</td>
                      <td className="py-3 pr-4 text-right">
                        {euros.format(
                          (row.is_credit_note ? -1 : 1) * Math.abs(row.total_ttc_cents / 100),
                        )}
                      </td>
                      <td className="py-3">
                        <span className="flex flex-wrap items-center gap-2">
                          <StatusBadge tone={row.status === "refusee" ? "danger" : "success"}>
                            {t.received[row.status as "prise_en_charge" | "refusee"] ?? row.status}
                          </StatusBadge>
                          <PdfLink id={row.id} />
                        </span>
                        {row.status_to_send && (
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {t.received.pending}
                          </span>
                        )}
                        {row.status === "prise_en_charge" && <Refuse id={row.id} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="max-w-3xl text-sm text-muted-foreground">{t.receivedHelp}</p>
        </Card>
      )}
    </div>
  );
}

function Retry({ id }: { id: string }) {
  const em = fr.admin.einvoices.emissions;
  const queryClient = useQueryClient();
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  if (state === "done") {
    return <span className="mt-1 block text-xs text-muted-foreground">{em.retried}</span>;
  }
  return (
    <span className="mt-2 flex flex-col gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        block={false}
        disabled={state === "busy"}
        onClick={async () => {
          setState("busy");
          const result = await retryMenaoInvoice(id).catch(() => ({ ok: false }));
          setState(result.ok ? "done" : "failed");
          if (result.ok) void queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
        }}
      >
        {state === "busy" ? em.retrying : em.retry}
      </Button>
      {state === "failed" && <span className="text-xs text-danger">{em.retryFailed}</span>}
    </span>
  );
}

function PdfLink({ id }: { id: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        className="text-sm font-medium text-primary underline-offset-2 hover:underline"
        onClick={async () => {
          const { url } = await menaoInvoicePdfUrl(id).catch(() => ({ url: null }));
          if (url) window.open(url, "_blank", "noopener");
          else setFailed(true);
        }}
      >
        {t.pdf}
      </button>
      {failed && <span className="text-xs text-danger">{t.pdfFailed}</span>}
    </>
  );
}

function Refuse({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("prix");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  if (!open) {
    return (
      <span className="mt-2 block">
        <Button
          type="button"
          size="sm"
          variant="outline"
          block={false}
          onClick={() => setOpen(true)}
        >
          {t.refuse}
        </Button>
      </span>
    );
  }
  return (
    <form
      className="mt-2 flex max-w-sm flex-col gap-2"
      aria-label={t.refuseTitle}
      onSubmit={async (e) => {
        e.preventDefault();
        setState("busy");
        const result = await refuseMenaoInvoice(id, reason, note).catch(() => ({ ok: false }));
        if (result.ok) {
          void queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
          setOpen(false);
          setState("idle");
        } else setState("failed");
      }}
    >
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t.refuseReason}
        <Select value={reason} onChange={(e) => setReason(e.target.value)}>
          {Object.entries(t.reasons).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t.refuseNote}
        <textarea
          value={note}
          maxLength={300}
          rows={2}
          onChange={(e) => setNote(e.target.value)}
          className="rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground"
        />
      </label>
      <span className="flex gap-2">
        <Button type="submit" size="sm" variant="danger" block={false} disabled={state === "busy"}>
          {state === "busy" ? t.refusing : t.refuseSubmit}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          block={false}
          onClick={() => setOpen(false)}
        >
          {t.cancel}
        </Button>
      </span>
      {state === "failed" && <span className="text-xs text-danger">{t.refuseFailed}</span>}
    </form>
  );
}
