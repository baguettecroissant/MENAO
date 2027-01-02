"use client";

import { matchClients, type CarnetClient, type ClientKind } from "@menao/validation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ClipboardList,
  Plus,
  Search,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition, type FormEvent } from "react";
import { Drawer } from "@/components/drawer";
import { pill } from "@/components/pro/section-tabs";
import { Alert, Button, Field, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { carnetKey, fetchCarnet } from "@/lib/artisan/clients-data";
import { createClientChantier } from "@/lib/artisan/clients-actions";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../app/space-context";
import { ClientForm, type ClientPrefill } from "./client-form";

const t = fr.pro.clients;
const td = t.drawer;
const tc = fr.pro.secretaryCalls;

type Step =
  | { kind: "door" }
  | { kind: "clients" }
  /** `typed` : nom déjà tapé dans la recherche, repris dans la fiche. */
  | { kind: "form"; clientKind: ClientKind; typed: string }
  | { kind: "chantier"; clientId: string };

/**
 * « Nouveau devis » d'Argent (F-285, ADR 0480, maquette lot 111) : deux portes (un de mes clients,
 * un chantier MENAO), le client du carnet ou un nouveau, puis le chantier ; l'éditeur s'ouvre
 * ensuite avec ses modèles et ses ouvrages.
 */
export function NewQuoteButton() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${pill} bg-primary text-primary-foreground hover:bg-primary-hover`}
      >
        <Plus aria-hidden="true" className="size-4" />
        {t.newQuote}
      </button>
      {open && <NewQuoteDrawer onClose={close} />}
    </>
  );
}

/** Appel de la secrétaire (F-424) : ce qu'elle a noté n'est pas à retaper. */
export type CallQuote = {
  name: string;
  /** Société au nom de laquelle il appelle (F-509) : fiche professionnelle, il reste son SIREN. */
  company?: string;
  title: string;
  prefill: ClientPrefill;
  /** « Ajouter au carnet » : la fiche du client seulement, sans devis. */
  clientOnly?: boolean;
  /** Client enregistré ou choisi, puis chantier créé : l'appel s'en souvient. */
  onAttach: (clientId: string, chantierId?: string) => Promise<void>;
};

export function NewQuoteDrawer({
  onClose,
  clientId = null,
  start = "door",
  tender,
  call,
}: {
  onClose: () => void;
  call?: CallQuote;
  /** Appel d'offres gagné (F-415) : son nom sert de titre, ses postes chiffrés de lignes. */
  tender?: { id: string; name: string };
  /** Accueil (F-291) : s'ouvre sur le choix du client, la porte « Un de mes clients » déjà prise. */
  start?: "door" | "clients";
  /** Client déjà choisi (fiche du carnet) : le tiroir s'ouvre sur le chantier. */
  clientId?: string | null;
}) {
  const { artisanId, software } = useProSpace();
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const { data: carnet } = useQuery({
    queryKey: carnetKey(artisanId),
    queryFn: () => fetchCarnet(supabase),
  });
  const [step, setStep] = useState<Step>(
    clientId
      ? { kind: "chantier", clientId }
      : call
        ? call.company
          ? { kind: "form", clientKind: "pro", typed: call.company }
          : { kind: "form", clientKind: "particulier", typed: call.name }
        : // Logiciel seul (F-515) : aucun chantier ne vient de MENAO, une seule porte.
          { kind: tender || software ? "clients" : start },
  );
  // Fiche ouverte depuis un appel : « Choisir un client de mon carnet » reste à portée.
  const fromCall =
    call && step.kind === "form" && step.typed === (call.company ?? call.name) ? call : undefined;
  function picked(id: string) {
    if (!call) return setStep({ kind: "chantier", clientId: id });
    void call.onAttach(id);
    if (call.clientOnly) onClose();
    else setStep({ kind: "chantier", clientId: id });
  }
  const refresh = () => queryClient.invalidateQueries({ queryKey: carnetKey(artisanId) });

  return (
    <Drawer
      open
      onClose={onClose}
      title={call?.clientOnly ? tc.addClient : td.title}
      backLabel={td.back}
      side
    >
      {step.kind === "door" && <Doors onMine={() => setStep({ kind: "clients" })} />}
      {step.kind === "clients" && (
        <ClientPicker
          clients={
            (tender || call
              ? carnet?.clients.filter((c) => c.origin === "client")
              : carnet?.clients) ?? null
          }
          clientsPro={carnet?.clientsPro ?? false}
          onBack={tender || call || software ? undefined : () => setStep({ kind: "door" })}
          lead={call || (software && !tender) ? null : td.tenderClient}
          onPick={picked}
          onNew={(clientKind, typed) => setStep({ kind: "form", clientKind, typed })}
        />
      )}
      {fromCall && (
        <div className="-mt-2 flex flex-col items-start gap-1.5">
          <p className="text-sm text-label">{call?.company ? tc.fromCallCompany : tc.fromCall}</p>
          <button
            type="button"
            onClick={() => setStep({ kind: "clients" })}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md text-sm font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <Search aria-hidden="true" className="size-4" />
            {tc.pickInstead}
          </button>
        </div>
      )}
      {step.kind === "form" && (
        <ClientForm
          initialKind={step.clientKind}
          clientsPro={carnet?.clientsPro ?? false}
          onCancel={() => (fromCall ? onClose() : setStep({ kind: "clients" }))}
          typed={step.typed}
          prefill={call?.prefill}
          onSaved={({ id }) => {
            void refresh();
            picked(id);
          }}
        />
      )}
      {step.kind === "chantier" && (
        <ChantierStep
          client={carnet?.clients.find((c) => c.client_id === step.clientId) ?? null}
          clientId={step.clientId}
          tender={tender}
          call={call}
          onBack={() => setStep({ kind: "clients" })}
        />
      )}
    </Drawer>
  );
}

function Doors({ onMine }: { onMine: () => void }) {
  const door =
    "flex w-full items-center gap-3.5 rounded-[1.25rem] border border-border bg-surface p-4 text-left transition-colors hover:border-ink/40 hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-semibold text-label">{td.forWho}</p>
      <button type="button" onClick={onMine} className={door}>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-background text-label">
          <UserRound aria-hidden="true" className="size-5" />
        </span>
        <span className="flex flex-1 flex-col">
          <span className="font-semibold">{td.mine}</span>
          <span className="text-sm text-muted-foreground">{td.mineHint}</span>
        </span>
        <ArrowRight aria-hidden="true" className="size-4 text-muted-foreground" />
      </button>
      <Link href={"/pro/chantiers" as AnyRoute} className={door}>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-background text-foreground">
          <ClipboardList aria-hidden="true" className="size-5" />
        </span>
        <span className="flex flex-1 flex-col">
          <span className="font-semibold">{td.menao}</span>
          <span className="text-sm text-muted-foreground">{td.menaoHint}</span>
        </span>
        <ArrowRight aria-hidden="true" className="size-4 text-muted-foreground" />
      </Link>
    </div>
  );
}

function ClientPicker({
  clients,
  clientsPro,
  onBack,
  lead,
  onPick,
  onNew,
}: {
  clients: CarnetClient[] | null;
  clientsPro: boolean;
  /** Absent : ce tiroir commence ici. */
  onBack?: () => void;
  /** Phrase à la place du retour. */
  lead: string | null;
  onPick: (id: string) => void;
  onNew: (kind: ClientKind, typed: string) => void;
}) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => matchClients(clients ?? [], query).slice(0, 30), [clients, query]);
  return (
    <div className="flex flex-col gap-4">
      {onBack ? (
        <BackButton label={td.forWho} onClick={onBack} />
      ) : (
        lead && <p className="-mt-2 text-sm text-label">{lead}</p>
      )}
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          aria-label={t.search}
          placeholder={t.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
          className={`${inputClasses} pl-10`}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          block={false}
          onClick={() => onNew("particulier", query)}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t.newParticulier}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          block={false}
          onClick={() => onNew("pro", query)}
        >
          <Building2 aria-hidden="true" className="size-4" />
          {t.newPro}
          {!clientsPro && (
            <span className="rounded-pill bg-background px-2 py-0.5 text-[0.6875rem] font-semibold text-muted-foreground">
              {t.proLocked}
            </span>
          )}
        </Button>
      </div>
      {clients === null ? (
        <p className="text-sm text-muted-foreground">…</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {clients.length === 0 ? t.empty : t.noMatch}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-[1.25rem] border border-border bg-surface">
          {shown.map((c) => (
            <li key={`${c.origin}-${c.client_id}`}>
              {c.origin === "client" ? (
                <button
                  type="button"
                  onClick={() => onPick(c.client_id)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-background focus-visible:bg-background focus-visible:outline-none"
                >
                  <ClientRowContent client={c} />
                </button>
              ) : (
                <Link
                  href={
                    (c.last_chantier_id
                      ? `/pro/chantiers/${c.last_chantier_id}`
                      : "/pro/chantiers") as AnyRoute
                  }
                  className="flex w-full items-center gap-3 px-4 py-3 hover:bg-background focus-visible:bg-background focus-visible:outline-none"
                >
                  <ClientRowContent client={c} />
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ClientAvatar({ client }: { client: Pick<CarnetClient, "kind" | "display_name"> }) {
  return client.kind === "pro" ? (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background text-label">
      <Building2 aria-hidden="true" className="size-5" />
    </span>
  ) : (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-background text-sm font-semibold"
    >
      {client.display_name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function ClientRowContent({ client: c }: { client: CarnetClient }) {
  return (
    <>
      <ClientAvatar client={c} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{c.display_name}</span>
        <span className="truncate text-[0.8125rem] text-muted-foreground">
          {[t.kinds[c.kind], c.ville_nom, t.summary(c.chantiers)].filter(Boolean).join(" · ")}
        </span>
      </span>
      {c.origin === "menao" && (
        <span className="shrink-0 rounded-pill bg-primary-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-primary-strong">
          {t.chipMenao}
        </span>
      )}
    </>
  );
}

function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 self-start text-sm font-medium text-label hover:text-foreground"
    >
      <ChevronLeft aria-hidden="true" className="size-4" />
      {label}
    </button>
  );
}

function ChantierStep({
  client,
  clientId,
  tender,
  call,
  onBack,
}: {
  client: CarnetClient | null;
  clientId: string;
  tender?: { id: string; name: string };
  call?: CallQuote;
  onBack: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(tender?.name ?? call?.title ?? "");
  const [other, setOther] = useState(false);
  const [address, setAddress] = useState({ adresse: "", codePostal: "", villeNom: "" });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const tf = t.form;

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await reachServer(
        createClientChantier(clientId, { title, ...(other ? address : {}) }),
      );
      const from = tender ? `?dpgf=${tender.id}` : "";
      if (result.ok) {
        // L'appel se range ; un échec ici ne retient pas le devis.
        await call?.onAttach(clientId, result.chantierId).catch(() => undefined);
        router.push(`/pro/chantiers/${result.chantierId}/devis${from}` as AnyRoute);
      } else {
        setErrors(result.fieldErrors ?? {});
        setError(result.error ?? null);
      }
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <BackButton label={td.backToClients} onClick={onBack} />
      {client && (
        <div className="flex items-center gap-3 rounded-[1.25rem] bg-background p-3.5">
          <ClientAvatar client={client} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{client.display_name}</span>
            <span className="truncate text-[0.8125rem] text-muted-foreground">
              {[client.adresse, [client.code_postal, client.ville_nom].filter(Boolean).join(" ")]
                .filter(Boolean)
                .join(", ") || t.kinds[client.kind]}
            </span>
          </span>
        </div>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      <Field
        label={td.titleLabel}
        name="title"
        placeholder={td.titlePlaceholder}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        errors={errors.title}
        maxLength={300}
        autoFocus
        required
      />
      <label className="flex items-center gap-3 text-[0.9375rem]">
        <input
          type="checkbox"
          checked={other}
          onChange={(e) => setOther(e.target.checked)}
          className="size-[1.125rem] shrink-0 accent-ink"
        />
        {td.otherAddress}
      </label>
      {other && (
        <>
          <Field
            label={tf.address}
            name="adresse"
            autoComplete="street-address"
            value={address.adresse}
            onChange={(e) => setAddress((a) => ({ ...a, adresse: e.target.value }))}
            errors={errors.adresse}
          />
          <div className="grid grid-cols-[8rem_1fr] gap-4">
            <Field
              label={tf.postcode}
              name="codePostal"
              inputMode="numeric"
              value={address.codePostal}
              onChange={(e) => setAddress((a) => ({ ...a, codePostal: e.target.value }))}
              errors={errors.codePostal}
            />
            <Field
              label={tf.city}
              name="villeNom"
              value={address.villeNom}
              onChange={(e) => setAddress((a) => ({ ...a, villeNom: e.target.value }))}
              errors={errors.villeNom}
            />
          </div>
        </>
      )}
      <Hint>{tender ? td.tenderHint : td.templateHint}</Hint>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? td.creating : td.create}
        {!pending && <ArrowRight aria-hidden="true" className="size-4" />}
      </Button>
    </form>
  );
}
