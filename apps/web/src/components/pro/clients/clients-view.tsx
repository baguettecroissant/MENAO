"use client";

import { matchClients, type CarnetClient } from "@menao/validation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Download,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Drawer } from "@/components/drawer";
import { ClientNotes } from "@/components/pro/notes/linked-notes";
import { ListPanel } from "@/components/list-kit";
import { Alert, Button, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { archiveClient } from "@/lib/artisan/clients-actions";
import { carnetKey, fetchClientChantiers, type Carnet } from "@/lib/artisan/clients-data";
import { formatDay, formatPhone } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/client";
import { useArrival } from "@/lib/use-arrival";
import { useProSpace } from "../app/space-context";
import { useArchivedInvoices } from "../import/use-archived-invoices";
import { ClientForm } from "./client-form";
import { ClientAvatar, NewQuoteDrawer } from "./new-quote-drawer";

const t = fr.pro.clients;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

type Panel =
  | { kind: "fiche"; id: string }
  | { kind: "edit"; id: string }
  | { kind: "new" }
  | { kind: "quote"; id: string }
  | null;

/**
 * Carnet de clients d'Argent (F-285, ADR 0480, maquette lot 111) : clients de l'artisan et clients
 * venus par MENAO (lecture seule), recherche, fiche avec le signé, nouveau devis en un geste.
 */
export function ClientsView({ carnet }: { carnet: Carnet }) {
  const { artisanId } = useProSpace();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  // « Nouveau client » du bouton « + » (F-454).
  useArrival("ajouter", () => setPanel({ kind: "new" }));
  // « Voir sa fiche », depuis un appel (F-509).
  useArrival("client", (id) => setPanel({ kind: "fiche", id }));
  const refresh = () => queryClient.invalidateQueries({ queryKey: carnetKey(artisanId) });

  // Ses factures d'avant MENAO (F-519), comptées par client.
  const { data: archived } = useArchivedInvoices();
  const before = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { client_id } of archived ?? [])
      if (client_id) counts.set(client_id, (counts.get(client_id) ?? 0) + 1);
    return counts;
  }, [archived]);

  const archivedCount = carnet.clients.filter((c) => c.archived).length;
  const shown = useMemo(
    () => matchClients(carnet.clients, query, { archived: showArchived }),
    [carnet.clients, query, showArchived],
  );
  const current =
    panel && panel.kind !== "new"
      ? (carnet.clients.find((c) => c.client_id === panel.id) ?? null)
      : null;

  return (
    <main className="mx-auto flex w-full max-w-app flex-col gap-4 px-4 pt-5 pb-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-64">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            aria-label={t.search}
            placeholder={t.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-12 w-full rounded-pill border border-border bg-surface pr-4 pl-12 text-base text-foreground placeholder:text-muted-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          />
        </div>
        <ButtonLink href={"/pro/reprise" as Route} variant="outline">
          <Download aria-hidden="true" className="size-4" />
          {fr.pro.reprise.import}
        </ButtonLink>
        <Button
          type="button"
          variant="outline"
          block={false}
          onClick={() => setPanel({ kind: "new" })}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t.form.newTitle}
        </Button>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-card border border-dashed border-border px-5 py-8 text-center text-sm text-muted-foreground">
          {carnet.clients.length === 0 ? t.empty : t.noMatch}
        </p>
      ) : (
        <ListPanel label={t.title}>
          {shown.map((c) => (
            <li
              key={`${c.origin}-${c.client_id}`}
              className={`flex items-center ${c.archived ? "opacity-60" : ""}`}
            >
              <button
                type="button"
                onClick={() => setPanel({ kind: "fiche", id: c.client_id })}
                className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:gap-4 sm:px-5"
              >
                <ClientAvatar client={c} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  {/* Petit écran : l'étiquette passe à la ligne plutôt que de couper le nom. */}
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate text-base font-semibold">{c.display_name}</span>
                    {c.origin === "menao" && <MenaoChip />}
                  </span>
                  <span className="truncate text-sm text-muted-foreground">
                    {[
                      t.kinds[c.kind],
                      c.ville_nom,
                      (c.chantiers > 0 || !before.get(c.client_id)) && t.summary(c.chantiers),
                      before.has(c.client_id) &&
                        fr.pro.reprise.documents(before.get(c.client_id) ?? 0),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {c.signed_ttc_cents > 0 && (
                  <span className="hidden shrink-0 flex-col items-end sm:flex">
                    <span className="font-display text-base font-bold tabular-nums">
                      {euros.format(c.signed_ttc_cents / 100)}
                    </span>
                    <span className="text-xs text-muted-foreground">{t.signed}</span>
                  </span>
                )}
                <ChevronRight
                  aria-hidden="true"
                  className={`size-5 shrink-0 text-subtle-foreground ${c.phone ? "max-sm:hidden" : ""}`}
                />
              </button>
              {/* Appeler sans ouvrir la fiche (F-454, ADR 0616). */}
              {c.phone && (
                <a
                  href={`tel:${c.phone}`}
                  aria-label={t.call(c.display_name)}
                  className="mr-4 inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-strong transition-colors hover:bg-primary-soft/70 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:mr-5"
                >
                  <Phone aria-hidden="true" className="size-5" />
                </a>
              )}
            </li>
          ))}
        </ListPanel>
      )}
      {archivedCount > 0 && (
        <button
          type="button"
          onClick={() => setShowArchived((v) => !v)}
          className="self-start text-sm font-medium text-label underline-offset-4 hover:underline"
        >
          {showArchived ? t.hideArchived : t.showArchived(archivedCount)}
        </button>
      )}

      {panel?.kind === "new" && (
        <Drawer
          open
          onClose={() => setPanel(null)}
          title={t.form.newTitle}
          backLabel={t.drawer.back}
          side
        >
          <ClientForm
            clientsPro={carnet.clientsPro}
            onCancel={() => setPanel(null)}
            onSaved={({ id }) => {
              void refresh();
              setPanel({ kind: "fiche", id });
            }}
          />
        </Drawer>
      )}
      {panel?.kind === "edit" && current && (
        <Drawer
          open
          onClose={() => setPanel(null)}
          title={t.form.editTitle}
          backLabel={t.drawer.back}
          side
        >
          <ClientForm
            client={current}
            clientsPro={carnet.clientsPro}
            onCancel={() => setPanel({ kind: "fiche", id: current.client_id })}
            onSaved={() => {
              void refresh();
              setPanel({ kind: "fiche", id: current.client_id });
            }}
          />
        </Drawer>
      )}
      {panel?.kind === "fiche" && current && (
        <Drawer
          open
          onClose={() => setPanel(null)}
          title={current.display_name}
          backLabel={t.drawer.back}
          side
        >
          <ClientFiche
            client={current}
            onEdit={() => setPanel({ kind: "edit", id: current.client_id })}
            onQuote={() => setPanel({ kind: "quote", id: current.client_id })}
            onArchived={() => {
              void refresh();
              setPanel(null);
            }}
          />
        </Drawer>
      )}
      {panel?.kind === "quote" && (
        <NewQuoteDrawer clientId={panel.id} onClose={() => setPanel(null)} />
      )}
    </main>
  );
}

function MenaoChip() {
  return (
    <span className="shrink-0 rounded-pill bg-primary-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-primary-strong">
      {t.chipMenao}
    </span>
  );
}

function ClientFiche({
  client: c,
  onEdit,
  onQuote,
  onArchived,
}: {
  client: CarnetClient;
  onEdit: () => void;
  onQuote: () => void;
  onArchived: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const mine = c.origin === "client";
  const address = [c.adresse, [c.code_postal, c.ville_nom].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3.5">
        <ClientAvatar client={c} />
        <div className="flex min-w-0 flex-col">
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            {t.kinds[c.kind]}
            {!mine && <MenaoChip />}
          </span>
          {c.siren && (
            <span className="text-sm text-muted-foreground tabular-nums">
              {t.form.siren} {c.siren.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")}
            </span>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-[1.25rem] bg-background p-4">
          <dt className="text-xs font-semibold text-muted-foreground">{t.signedTotal}</dt>
          {c.signed_ttc_cents > 0 ? (
            <dd className="font-display text-xl font-bold tabular-nums">
              {euros.format(c.signed_ttc_cents / 100)}
            </dd>
          ) : (
            <dd className="pt-1 text-[0.9375rem] text-muted-foreground">{t.nothingSigned}</dd>
          )}
        </div>
        <div className="rounded-[1.25rem] bg-background p-4">
          <dt className="text-xs font-semibold text-muted-foreground">{t.chantiersLabel}</dt>
          <dd className="font-display text-xl font-bold">{t.summary(c.chantiers)}</dd>
        </div>
      </dl>
      {c.last_activity_at && (
        <p className="-mt-2 text-sm text-muted-foreground">
          {t.lastActivity(formatDay(c.last_activity_at))}
        </p>
      )}

      {(c.phone || c.email || address) && (
        <ul className="flex flex-col gap-2 text-[0.9375rem]">
          {c.phone && (
            <li>
              <a
                href={`tel:${c.phone}`}
                className="inline-flex items-center gap-2.5 hover:underline"
              >
                <Phone aria-hidden="true" className="size-4 text-muted-foreground" />
                {formatPhone(c.phone)}
              </a>
            </li>
          )}
          {c.email && (
            <li>
              <a
                href={`mailto:${c.email}`}
                className="inline-flex items-center gap-2.5 break-all hover:underline"
              >
                <Mail aria-hidden="true" className="size-4 text-muted-foreground" />
                {c.email}
              </a>
            </li>
          )}
          {address && <li className="text-muted-foreground">{address}</li>}
        </ul>
      )}
      {c.notes && (
        <p className="rounded-[1.25rem] border border-border px-4 py-3 text-sm whitespace-pre-line">
          {c.notes}
        </p>
      )}
      {c.last_chantier_id && <ClientChantiers client={c} lastId={c.last_chantier_id} />}
      {mine && <ClientNotes id={c.client_id} name={c.display_name} />}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="flex flex-col gap-2">
        {mine ? (
          <>
            {!c.archived && (
              <Button type="button" size="lg" onClick={onQuote}>
                <Plus aria-hidden="true" className="size-4" />
                {t.newQuote}
              </Button>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="ghost" size="sm" block={false} onClick={onEdit}>
                <Pencil aria-hidden="true" className="size-4" />
                {t.edit}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                block={false}
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await reachServer(archiveClient(c.client_id, !c.archived));
                    if (r.ok) onArchived();
                    else setError(r.error ?? fr.errors.generic);
                  })
                }
              >
                {c.archived ? (
                  <ArchiveRestore aria-hidden="true" className="size-4" />
                ) : (
                  <Archive aria-hidden="true" className="size-4" />
                )}
                {c.archived ? t.unarchive : t.archive}
              </Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{t.menaoHint}</p>
        )}
      </div>
    </div>
  );
}

/** Tous ses chantiers, un lien chacun (F-491) ; liste indisponible : le dernier reste ouvert. */
function ClientChantiers({ client, lastId }: { client: CarnetClient; lastId: string }) {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const { data, isError } = useQuery({
    queryKey: [...carnetKey(artisanId), "chantiers", client.client_id],
    queryFn: () => fetchClientChantiers(supabase, artisanId, client),
    // Le dernier chantier est déjà connu : un seul, rien à lister.
    enabled: client.chantiers > 1,
  });
  if (client.chantiers <= 1 || isError) {
    return (
      <div className="flex flex-col gap-2">
        {isError && <p className="text-sm text-muted-foreground">{t.chantiersFailed}</p>}
        <ButtonLink href={`/pro/chantiers/${lastId}` as AnyRoute} variant="outline">
          {isError ? t.openLastChantier : t.openChantier}
        </ButtonLink>
      </div>
    );
  }
  return (
    <section aria-label={t.chantiersLabel} aria-busy={!data}>
      <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-[1.25rem] border border-border">
        {data
          ? data.map((chantier) => (
              <li key={chantier.id}>
                <Link
                  href={`/pro/chantiers/${chantier.id}` as AnyRoute}
                  className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[0.9375rem] font-semibold">
                      {chantier.title}
                    </span>
                    <span className="truncate text-sm text-muted-foreground">
                      {[fr.pro.chantiers.status[chantier.status], chantier.ville_nom]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-5 shrink-0 text-subtle-foreground"
                  />
                </Link>
              </li>
            ))
          : Array.from({ length: Math.min(client.chantiers, 5) }, (_, i) => (
              <li key={i} className="px-4 py-3">
                <span className="block h-8 animate-pulse rounded-lg bg-background" />
              </li>
            ))}
      </ul>
    </section>
  );
}
