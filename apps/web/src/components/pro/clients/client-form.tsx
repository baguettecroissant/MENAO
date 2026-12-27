"use client";

import { clientFromSearch } from "@menao/core";
import type { CarnetClient, ClientFormInput, ClientKind } from "@menao/validation";
import { Building2, Lock, Plus, Search, User } from "lucide-react";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { DrawerFooter } from "@/components/drawer";
import { Alert, Button, Field, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { searchCompanies, type CompanySuggestion } from "@/lib/artisan/company-search";
import { saveClient } from "@/lib/artisan/clients-actions";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.clients;
const tf = t.form;

type Values = Record<keyof Omit<ClientFormInput, "kind">, string>;

const fromClient = (c: CarnetClient | null): Values => ({
  firstName: c?.first_name ?? "",
  lastName: c?.last_name ?? "",
  companyName: c?.company_name ?? "",
  siren: c?.siren ?? "",
  vatNumber: c?.vat_number ?? "",
  email: c?.email ?? "",
  phone: c?.phone ?? "",
  adresse: c?.adresse ?? "",
  codePostal: c?.code_postal ?? "",
  villeNom: c?.ville_nom ?? "",
  notes: c?.notes ?? "",
});

/** Rue seule : l'Annuaire des entreprises rend parfois l'adresse avec le code postal et la ville. */
function street(s: CompanySuggestion): string {
  const full = s.address ?? "";
  const tail = [s.postcode, s.city].filter(Boolean).join(" ");
  return tail && full.toUpperCase().endsWith(tail.toUpperCase())
    ? full.slice(0, -tail.length).trim()
    : full;
}

/** Client enregistré, de quoi l'afficher sans attendre la relecture du carnet. */
export type SavedClient = { id: string; name: string; kind: ClientKind; city: string | null };

export type ClientPrefill = Partial<Pick<Values, "phone" | "adresse" | "villeNom">>;

/** Au clavier, la fiche s'ouvre prête à taper ; au doigt, le clavier attend qu'on touche un champ. */
const focusFirst = (node: HTMLInputElement | null) => {
  if (node && window.matchMedia("(pointer: fine)").matches) node.focus();
};

/**
 * Fiche d'un client du carnet (F-285, ADR 0480, maquette lot 111 « Nouveau client ») : particulier
 * ou professionnel ; pour un pro, recherche au registre (même API de l'État que l'inscription).
 */
export function ClientForm({
  client = null,
  initialKind = "particulier",
  typed = "",
  prefill,
  clientsPro,
  onSaved,
  onCancel,
}: {
  client?: CarnetClient | null;
  initialKind?: ClientKind;
  /** Nom déjà tapé dans la recherche d'un client : il n'est pas à retaper (F-377). */
  typed?: string;
  /** Coordonnées déjà connues (appel de la secrétaire, F-424). */
  prefill?: ClientPrefill;
  /** Clients pros compris dans la formule (Premium et Ultimate). */
  clientsPro: boolean;
  onSaved: (client: SavedClient) => void;
  onCancel: () => void;
}) {
  const [kind, setKindState] = useState<ClientKind>(client?.kind ?? initialKind);
  const [values, setValues] = useState<Values>(() => ({
    ...fromClient(client),
    ...(client ? {} : { ...clientFromSearch(typed, initialKind), ...prefill }),
  }));
  const [noted, setNoted] = useState(Boolean(client?.notes));
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (key: keyof Values) => (e: { target: { value: string } }) => {
    // On corrige : les reproches s'effacent.
    if (Object.keys(errors).length > 0) setErrors({});
    setValues((v) => ({ ...v, [key]: e.target.value }));
  };
  const proLocked = kind === "pro" && !clientsPro && client?.kind !== "pro";

  function setKind(next: ClientKind) {
    setKindState(next);
    setErrors({});
    if (client || !typed) return;
    // Le nom tapé passe de la personne à l'entreprise, s'il n'a pas été corrigé entre-temps.
    const before = clientFromSearch(typed, kind);
    const { firstName, lastName, companyName } = clientFromSearch(typed, next);
    setValues((v) =>
      v.firstName === before.firstName &&
      v.lastName === before.lastName &&
      v.companyName === before.companyName
        ? { ...v, firstName, lastName, companyName }
        : v,
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (proLocked) return;
    setError(null);
    start(async () => {
      const result = await reachServer(saveClient(client?.client_id ?? null, { kind, ...values }));
      if (result.ok) {
        const person = [values.firstName, values.lastName].map((v) => v.trim()).filter(Boolean);
        onSaved({
          id: result.id,
          name: (kind === "pro" && values.companyName.trim()) || person.join(" "),
          kind,
          city: values.villeNom.trim() || null,
        });
      } else {
        setErrors(result.fieldErrors ?? {});
        setError(result.error ?? null);
      }
    });
  }

  const err = (key: string) => errors[key];
  return (
    <form onSubmit={submit} noValidate className="flex flex-1 flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-semibold">{tf.kind}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["particulier", "pro"] as const).map((k) => (
            <label
              key={k}
              className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-input border border-border bg-surface px-3.5 text-[0.9375rem] font-medium has-[:checked]:border-foreground has-[:checked]:bg-background has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20"
            >
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
                className="sr-only"
              />
              {k === "pro" ? (
                <Building2 aria-hidden="true" className="size-4 shrink-0" />
              ) : (
                <User aria-hidden="true" className="size-4 shrink-0" />
              )}
              {t.kinds[k]}
              {k === "pro" && !clientsPro && (
                <Lock aria-label={t.proLocked} className="ml-auto size-3.5 text-muted-foreground" />
              )}
            </label>
          ))}
        </div>
      </fieldset>

      {proLocked ? (
        <Alert tone="info">{t.proLockedText}</Alert>
      ) : (
        <>
          {kind === "pro" && (
            <>
              {!client && (
                <CompanyLookup
                  typed={typed}
                  onPick={(s) =>
                    setValues((v) => ({
                      ...v,
                      companyName: s.name,
                      siren: s.siren,
                      adresse: street(s),
                      codePostal: s.postcode ?? "",
                      villeNom: s.city ?? "",
                    }))
                  }
                />
              )}
              <Field
                label={tf.companyName}
                name="companyName"
                value={values.companyName}
                onChange={set("companyName")}
                errors={err("companyName")}
                autoComplete="off"
                required
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={tf.siren}
                  name="siren"
                  inputMode="numeric"
                  autoComplete="off"
                  value={values.siren}
                  onChange={set("siren")}
                  errors={err("siren")}
                />
                <Field
                  label={tf.vat}
                  labelNote={`(${tf.optional})`}
                  name="vatNumber"
                  autoComplete="off"
                  value={values.vatNumber}
                  onChange={set("vatNumber")}
                  errors={err("vatNumber")}
                />
              </div>
              <SirenCheck
                siren={values.siren}
                onFound={(name) =>
                  setValues((v) => (v.companyName.trim() ? v : { ...v, companyName: name }))
                }
              />
            </>
          )}
          {/* Le navigateur proposerait les coordonnées de l'artisan, pas celles de son client. */}
          <div className="grid grid-cols-2 gap-4">
            <Field
              label={kind === "pro" ? tf.contactFirstName : tf.firstName}
              name="firstName"
              autoComplete="off"
              ref={!client && kind === "particulier" && !typed ? focusFirst : undefined}
              value={values.firstName}
              onChange={set("firstName")}
              errors={err("firstName")}
            />
            <Field
              label={kind === "pro" ? tf.contactLastName : tf.lastName}
              name="lastName"
              autoComplete="off"
              value={values.lastName}
              onChange={set("lastName")}
              errors={err("lastName")}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={tf.email}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="off"
              value={values.email}
              onChange={set("email")}
              errors={err("email")}
              hint={tf.emailHint}
            />
            <Field
              label={tf.phone}
              name="phone"
              type="tel"
              autoComplete="off"
              value={values.phone}
              onChange={set("phone")}
              errors={err("phone")}
            />
          </div>
          <Field
            label={kind === "pro" ? tf.billingAddress : tf.address}
            name="adresse"
            autoComplete="off"
            value={values.adresse}
            onChange={set("adresse")}
            errors={err("adresse")}
          />
          <div className="grid grid-cols-[8rem_1fr] gap-4">
            <Field
              label={tf.postcode}
              name="codePostal"
              inputMode="numeric"
              autoComplete="off"
              value={values.codePostal}
              onChange={set("codePostal")}
              errors={err("codePostal")}
            />
            <Field
              label={tf.city}
              name="villeNom"
              autoComplete="off"
              value={values.villeNom}
              onChange={set("villeNom")}
              errors={err("villeNom")}
            />
          </div>
          {noted ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="client-notes" className="text-sm font-semibold">
                {tf.notes}
              </label>
              <textarea
                id="client-notes"
                name="notes"
                rows={3}
                maxLength={1000}
                value={values.notes}
                onChange={set("notes")}
                aria-describedby="client-notes-hint"
                className={`${inputClasses} min-h-20 py-3`}
              />
              <Hint id="client-notes-hint">{tf.notesHint}</Hint>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setNoted(true)}
              className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md text-sm font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
            >
              <Plus aria-hidden="true" className="size-4" />
              {tf.notes}
            </button>
          )}
        </>
      )}
      <DrawerFooter>
        <div className="flex flex-col gap-3">
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" block={false} onClick={onCancel}>
              {tf.cancel}
            </Button>
            {!proLocked && (
              <Button type="submit" disabled={pending}>
                {pending ? tf.saving : tf.save}
              </Button>
            )}
          </div>
        </div>
      </DrawerFooter>
    </form>
  );
}

/**
 * SIREN vérifié au registre (lot 122, décision 3) : la facture électronique part vers l'entreprise
 * de ce SIREN. Trouvé : nom affiché (et rempli s'il manque) ; introuvable : avertissement, sans
 * bloquer l'enregistrement (registre momentanément injoignable, entreprise toute récente).
 */
function SirenCheck({ siren, onFound }: { siren: string; onFound: (name: string) => void }) {
  const digits = siren.replace(/\s/g, "");
  const valid = /^[0-9]{9}$/.test(digits);
  const [result, setResult] = useState<{ siren: string; name: string | null } | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      searchCompanies(digits, controller.signal)
        .then((r) => {
          const match = r.find((c) => c.siren === digits) ?? null;
          setResult({ siren: digits, name: match?.name ?? null });
          if (match?.name) onFound(match.name);
        })
        .catch(() => setResult(null))
        .finally(() => setLoading(false));
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // onFound change à chaque rendu : seule la saisie relance la vérification.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digits, valid]);
  if (!valid) return null;
  if (loading) return <Hint>{tf.sirenChecking}</Hint>;
  if (!result || result.siren !== digits) return null;
  return result.name ? (
    <Hint>{tf.sirenFound(result.name)}</Hint>
  ) : (
    <Alert tone="info">{tf.sirenUnknown}</Alert>
  );
}

/** Propositions du registre montrées sous le champ. */
const SHOWN = 5;

/**
 * Recherche au registre par SIREN ou nom ; un choix remplit nom, SIREN et adresse du siège. Une
 * société fermée se voit, sans pouvoir être choisie.
 */
function CompanyLookup({
  typed,
  onPick,
}: {
  /** Nom déjà tapé : la recherche part toute seule. */
  typed: string;
  onPick: (s: CompanySuggestion) => void;
}) {
  const [query, setQuery] = useState(typed);
  /** `results` nul : le registre n'a pas répondu. */
  const [search, setSearch] = useState<{
    query: string;
    results: CompanySuggestion[] | null;
  } | null>(null);
  const [found, setFound] = useState(false);
  const q = query.trim();
  // Moins de 3 caractères : aucune proposition (les anciennes ne s'affichent plus).
  const active = q.length >= 3 && !found;
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchCompanies(q, controller.signal)
        .then((results) =>
          [...results].sort((a, b) => Number(b.active) - Number(a.active)).slice(0, SHOWN),
        )
        .catch(() => null)
        .then((results) => {
          if (!controller.signal.aborted) setSearch({ query: q, results });
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, active]);
  const answer = active && search?.query === q ? search : null;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="company-lookup" className="text-sm font-semibold">
        {tf.companySearch}
      </label>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          id="company-lookup"
          ref={focusFirst}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setFound(false);
          }}
          autoComplete="off"
          className={`${inputClasses} pl-10`}
        />
      </div>
      <div aria-live="polite">
        {active && !answer && <Hint>{tf.companySearching}</Hint>}
        {found && <Hint tone="success">{tf.companyFound}</Hint>}
        {answer && !answer.results?.length && (
          <Hint>{answer.results ? tf.companyNone : tf.companyUnavailable}</Hint>
        )}
      </div>
      {answer?.results && answer.results.length > 0 && (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-input border border-border bg-surface">
          {answer.results.map((r) => (
            <li key={r.siret}>
              <button
                type="button"
                disabled={!r.active}
                onClick={() => {
                  onPick(r);
                  setQuery(r.name);
                  setFound(true);
                }}
                className="flex w-full flex-col items-start px-4 py-2.5 text-left hover:bg-background focus-visible:bg-background focus-visible:outline-none disabled:opacity-55 disabled:hover:bg-surface"
              >
                <span className="text-sm font-semibold">{r.name}</span>
                <span className="text-[0.8125rem] text-muted-foreground">
                  {[
                    r.siren.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3"),
                    r.city,
                    r.active ? null : tf.companyClosed,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
