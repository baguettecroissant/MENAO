"use client";

import type { CarnetClient, ClientKind } from "@menao/validation";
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
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition, type FormEvent } from "react";
import { Drawer } from "@/components/drawer";
import { pill } from "@/components/pro/section-tabs";
import { Alert, Button, Field, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { carnetKey, fetchCarnet } from "@/lib/artisan/clients-data";
import { createClientChantier } from "@/lib/artisan/clients-actions";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../app/space-context";
import { ClientForm } from "./client-form";

const t = fr.pro.clients;
const td = t.drawer;

type Step =
  | { kind: "door" }
  | { kind: "clients" }
  | { kind: "form"; clientKind: ClientKind }
  | { kind: "chantier"; clientId: string };

/** Recherche sans accents ni casse. */
const fold = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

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
        className={`${pill} bg-foreground text-surface hover:bg-foreground/90`}
      >
        <Plus aria-hidden="true" className="size-4" />
        {t.newQuote}
      </button>
      {open && <NewQuoteDrawer onClose={close} />}
    </>
  );
}

export function NewQuoteDrawer({
  onClose,
  clientId = null,
  start = "door",
}: {
  onClose: () => void;
  /** Accueil (F-291) : s'ouvre sur le choix du client, la porte « Un de mes clients » déjà prise. */
  start?: "door" | "clients";
  /** Client déjà choisi (fiche du carnet) : le tiroir s'ouvre sur le chantier. */
  clientId?: string | null;
}) {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const { data: carnet } = useQuery({
    queryKey: carnetKey(artisanId),
    queryFn: () => fetchCarnet(supabase),
  });
  const [step, setStep] = useState<Step>(
    clientId ? { kind: "chantier", clientId } : { kind: start },
  );
  const refresh = () => queryClient.invalidateQueries({ queryKey: carnetKey(artisanId) });

  return (
    <Drawer open onClose={onClose} title={td.title} backLabel={td.back} side>
      {step.kind === "door" && <Doors onMine={() => setStep({ kind: "clients" })} />}
      {step.kind === "clients" && (
        <ClientPicker
          clients={carnet?.clients ?? null}
          clientsPro={carnet?.clientsPro ?? false}
          onBack={() => setStep({ kind: "door" })}
          onPick={(id) => setStep({ kind: "chantier", clientId: id })}
          onNew={(clientKind) => setStep({ kind: "form", clientKind })}
        />
      )}
      {step.kind === "form" && (
        <ClientForm
          initialKind={step.clientKind}
          clientsPro={carnet?.clientsPro ?? false}
          onCancel={() => setStep({ kind: "clients" })}
          onSaved={(id) => {
            void refresh();
            setStep({ kind: "chantier", clientId: id });
          }}
        />
      )}
      {step.kind === "chantier" && (
        <ChantierStep
          client={carnet?.clients.find((c) => c.client_id === step.clientId) ?? null}
          clientId={step.clientId}
          onBack={() => setStep({ kind: "clients" })}
        />
      )}
    </Drawer>
  );
}

function Doors({ onMine }: { onMine: () => void }) {
  const door =
    "flex w-full items-center gap-3.5 rounded-[1.25rem] border border-border bg-surface p-4 text-left transition-colors hover:border-foreground/40 hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-semibold text-label">{td.forWho}</p>
      <button type="button" onClick={onMine} className={door}>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong">
          <UserRound aria-hidden="true" className="size-5" />
        </span>
        <span className="flex flex-1 flex-col">
          <span className="font-semibold">{td.mine}</span>
          <span className="text-sm text-muted-foreground">{td.mineHint}</span>
        </span>
        <ArrowRight aria-hidden="true" className="size-4 text-muted-foreground" />
      </button>
      <Link href={"/pro/chantiers" as Route} className={door}>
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
  onPick,
  onNew,
}: {
  clients: CarnetClient[] | null;
  clientsPro: boolean;
  onBack: () => void;
  onPick: (id: string) => void;
  onNew: (kind: ClientKind) => void;
}) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = fold(query.trim());
    return (clients ?? [])
      .filter((c) => !c.archived)
      .filter(
        (c) =>
          !q ||
          fold(
            [c.display_name, c.company_name, c.ville_nom, c.email].filter(Boolean).join(" "),
          ).includes(q),
      )
      .slice(0, 30);
  }, [clients, query]);
  return (
    <div className="flex flex-col gap-4">
      <BackButton label={td.forWho} onClick={onBack} />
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
          onClick={() => onNew("particulier")}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t.newParticulier}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          block={false}
          onClick={() => onNew("pro")}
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
                      : "/pro/chantiers") as Route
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

export function ClientAvatar({ client }: { client: CarnetClient }) {
  return client.kind === "pro" ? (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong">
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
  onBack,
}: {
  client: CarnetClient | null;
  clientId: string;
  onBack: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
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
      const result = await createClientChantier(clientId, {
        title,
        ...(other ? address : {}),
      });
      if (result.ok) router.push(`/pro/chantiers/${result.chantierId}/devis` as Route);
      else {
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
          className="size-[1.125rem] shrink-0 accent-foreground"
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
      <Hint>{td.templateHint}</Hint>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? td.creating : td.create}
        {!pending && <ArrowRight aria-hidden="true" className="size-4" />}
      </Button>
    </form>
  );
}
