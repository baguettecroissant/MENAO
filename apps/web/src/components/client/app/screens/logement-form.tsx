"use client";

import {
  LOGEMENT_CHAUFFAGES,
  LOGEMENT_STATUTS,
  LOGEMENT_TYPES,
  LOGEMENT_USAGE_TEXTS,
  type ClientLogement,
  type LogementUsage,
} from "@menao/core";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useActionState, useState } from "react";
import { Alert, Button, Field, SelectField } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { saveHome } from "@/lib/client/logement-actions";
import { clientKey } from "@/lib/client/queries";
import type { LogementView } from "@/lib/client/views";
import { useActionSuccess } from "@/lib/use-action-success";

const t = fr.clientSpace;
const m = t.homes;

export type Home = LogementView["homes"][number];

/** Après un ajout, une modification ou une suppression : les écrans qui montrent les biens. */
export function refreshHomes(queryClient: QueryClient) {
  return Promise.all(
    (["logement", "accueil", "nouvelle-demande"] as const).map((kind) =>
      queryClient.invalidateQueries({ queryKey: clientKey(kind) }),
    ),
  );
}

/** La fiche telle qu'elle est dans le formulaire, avant l'enregistrement : pour la façade seule. */
function draftOf(form: HTMLFormElement): ClientLogement {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? "").trim() || null;
  const number = (name: string) => {
    const value = Number.parseInt(text(name) ?? "", 10);
    return Number.isNaN(value) ? null : value;
  };
  return {
    adresse: text("adresse"),
    code_postal: text("code_postal"),
    ville_nom: text("ville_nom"),
    type: text("type"),
    etage: number("etage"),
    ascenseur: text("ascenseur") === null ? null : text("ascenseur") === "true",
    surface_m2: number("surface_m2"),
    pieces: number("pieces"),
    annee_construction: number("annee_construction"),
    chauffage: text("chauffage"),
    statut: text("statut"),
  };
}

export /**
 * Fiche d'un bien : son usage, son nom, son adresse et sa description. Un nouveau bien arrive avec
 * l'usage choisi à l'écran précédent.
 */
function LogementForm({
  usage: initialUsage,
  nom: initialName = null,
  logement,
  named,
  usages,
  onPreview,
  onSaved,
  onCancel,
}: {
  usage: LogementUsage;
  nom?: string | null;
  logement: Home | null;
  /** Plusieurs biens : nom et usage dans la fiche. Un seul : comme avant. */
  named: boolean;
  /** Usages proposés : une seule résidence principale par compte. */
  usages: readonly LogementUsage[];
  /** À chaque saisie, pour la façade. */
  onPreview: (draft: ClientLogement) => void;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const lt = t.logement;
  const f = lt.form;
  const queryClient = useQueryClient();
  const [state, action, pending] = useActionState(reachAction(saveHome), initialFormState);
  const [type, setType] = useState(logement?.type ?? "");
  const [usage, setUsage] = useState<LogementUsage>(initialUsage);
  useActionSuccess(state, () => {
    void refreshHomes(queryClient);
    onSaved(state.values?.id ?? "");
  });
  const err = state.fieldErrors ?? {};
  const value = (name: string, fallback: unknown) =>
    state.values?.[name] ?? (fallback === null || fallback === undefined ? "" : String(fallback));
  return (
    <form
      action={action}
      onChange={(event) => onPreview(draftOf(event.currentTarget))}
      className="flex flex-col gap-4"
      noValidate
    >
      {logement && <input type="hidden" name="id" value={logement.id} />}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {named ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={usage === "client" ? m.clientName : m.name}
            labelNote={usage === "client" ? undefined : m.optional}
            name="nom"
            maxLength={80}
            defaultValue={value("nom", logement?.nom ?? initialName)}
            errors={err.nom}
          />
          <SelectField
            label={m.usage}
            name="usage"
            value={usage}
            onChange={(e) => setUsage(e.target.value as LogementUsage)}
            errors={err.usage}
          >
            {usages.map((key) => (
              <option key={key} value={key}>
                {LOGEMENT_USAGE_TEXTS[key].choice}
              </option>
            ))}
          </SelectField>
        </div>
      ) : (
        <>
          <input type="hidden" name="usage" value={usage} />
          <input type="hidden" name="nom" value={logement?.nom ?? ""} />
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Field
          label={f.adresse}
          name="adresse"
          autoComplete="street-address"
          defaultValue={value("adresse", logement?.adresse)}
          errors={err.adresse}
        />
        <Field
          label={f.codePostal}
          name="code_postal"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={5}
          defaultValue={value("code_postal", logement?.code_postal)}
          errors={err.code_postal}
        />
        <Field
          label={f.ville}
          name="ville_nom"
          autoComplete="address-level2"
          defaultValue={value("ville_nom", logement?.ville_nom)}
          errors={err.ville_nom}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label={f.type}
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          errors={err.type}
        >
          <option value="">{f.choose}</option>
          {LOGEMENT_TYPES.map((v) => (
            <option key={v} value={v}>
              {lt.types[v]}
            </option>
          ))}
        </SelectField>
        {type === "appartement" && (
          <>
            <Field
              label={f.etage}
              name="etage"
              inputMode="numeric"
              hint={f.etageHint}
              defaultValue={value("etage", logement?.etage)}
              errors={err.etage}
            />
            <SelectField
              label={f.ascenseur}
              name="ascenseur"
              defaultValue={value("ascenseur", logement?.ascenseur)}
              errors={err.ascenseur}
            >
              <option value="">{f.choose}</option>
              <option value="true">{f.yes}</option>
              <option value="false">{f.no}</option>
            </SelectField>
          </>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label={f.surface}
          name="surface_m2"
          inputMode="numeric"
          defaultValue={value("surface_m2", logement?.surface_m2)}
          errors={err.surface_m2}
        />
        <Field
          label={f.pieces}
          name="pieces"
          inputMode="numeric"
          defaultValue={value("pieces", logement?.pieces)}
          errors={err.pieces}
        />
        <Field
          label={f.annee}
          name="annee_construction"
          inputMode="numeric"
          maxLength={4}
          defaultValue={value("annee_construction", logement?.annee_construction)}
          errors={err.annee_construction}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={f.chauffage}
          name="chauffage"
          defaultValue={value("chauffage", logement?.chauffage)}
          errors={err.chauffage}
        >
          <option value="">{f.choose}</option>
          {LOGEMENT_CHAUFFAGES.map((v) => (
            <option key={v} value={v}>
              {lt.chauffages[v]}
            </option>
          ))}
        </SelectField>
        {usage !== "client" && (
          <SelectField
            label={f.statut}
            name="statut"
            defaultValue={value(
              "statut",
              logement ? logement.statut : usage === "location" ? "proprietaire_bailleur" : "",
            )}
            errors={err.statut}
          >
            <option value="">{f.choose}</option>
            {LOGEMENT_STATUTS.map((v) => (
              <option key={v} value={v}>
                {lt.statuts[v]}
              </option>
            ))}
          </SelectField>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="md" block={false} disabled={pending}>
          {lt.save}
        </Button>
        <Button type="button" variant="secondary" size="md" block={false} onClick={onCancel}>
          {lt.cancel}
        </Button>
      </div>
    </form>
  );
}
