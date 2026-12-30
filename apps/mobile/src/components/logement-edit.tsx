import {
  LOGEMENT_CHAUFFAGES,
  LOGEMENT_STATUTS,
  LOGEMENT_TYPES,
  LOGEMENT_USAGES,
  LOGEMENT_USAGE_TEXTS,
  isLogementUsage,
  type LogementUsage,
} from "@menao/core";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { type LogementRow } from "@/components/logement-screen";
import { ActionScreen, ActionSubmit } from "@/components/pro/action-kit";
import { FicheCard, FicheSkeleton } from "@/components/pro/fiche-kit";
import { FieldPair, SwitchCard, ToolField } from "@/components/pro/tools-kit";
import { RadioGroup } from "@/components/radio-group";
import { fr } from "@/i18n/fr";
import { loadHomes, saveHome, type Home, type SaveHomeResult } from "@/lib/logement";
import { goBack } from "@/lib/navigation";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";

const t = fr.clientSpace.logement;
const m = fr.clientSpace.homes;

type Form = {
  usage: LogementUsage;
  nom: string;
  adresse: string;
  code_postal: string;
  ville_nom: string;
  type: string | null;
  etage: string;
  ascenseur: boolean;
  surface_m2: string;
  pieces: string;
  annee_construction: string;
  chauffage: string | null;
  statut: string | null;
};

const text = (value: number | string | null) => (value === null ? "" : String(value));

function formOf(l: Home | null): Form {
  return {
    usage: isLogementUsage(l?.usage) ? l.usage : "principale",
    nom: text(l?.nom ?? null),
    adresse: text(l?.adresse ?? null),
    code_postal: text(l?.code_postal ?? null),
    ville_nom: text(l?.ville_nom ?? null),
    type: l?.type ?? null,
    etage: text(l?.etage ?? null),
    ascenseur: l?.ascenseur ?? false,
    surface_m2: text(l?.surface_m2 ?? null),
    pieces: text(l?.pieces ?? null),
    annee_construction: text(l?.annee_construction ?? null),
    chauffage: l?.chauffage ?? null,
    statut: l?.statut ?? null,
  };
}

const options = <V extends string>(values: readonly V[], labels: Record<string, string>) =>
  values.map((value) => ({ value, label: labels[value] ?? value }));

/**
 * Modification d'une rubrique d'un logement (F-237, F-477) : seuls les champs de la rubrique
 * touchée, les autres repris tels quels ; enregistrement direct après validation par le schéma
 * partagé avec le site. `homeId` null : le tout premier logement, pas encore enregistré.
 */
export function LogementEditScreen({ homeId, row }: { homeId: string | null; row: LogementRow }) {
  const [homes] = useFocusData(loadHomes);
  if (homes === undefined) return <FicheSkeleton />;
  const home = homes?.find((h) => h.id === homeId) ?? null;
  if (homes === null || (homeId && !home)) {
    return (
      <ActionScreen title={t.rows[row]}>
        <Notice tone="error">{t.unavailable}</Notice>
      </ActionScreen>
    );
  }
  // Une seule résidence principale par compte.
  const usages = LOGEMENT_USAGES.filter(
    (usage) =>
      usage !== "principale" || !homes.some((h) => h.id !== homeId && h.usage === "principale"),
  );
  return <EditForm homeId={homeId} row={row} initial={formOf(home)} usages={usages} />;
}

function EditForm({
  homeId,
  row,
  initial,
  usages,
}: {
  homeId: string | null;
  row: LogementRow;
  initial: Form;
  usages: readonly LogementUsage[];
}) {
  const [form, setForm] = useState(initial);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<SaveHomeResult | null>(null);
  const errors = result && !result.ok ? (result.fieldErrors ?? {}) : {};
  const set =
    <K extends keyof Form>(field: K) =>
    (value: Form[K]) =>
      setForm((current) => ({ ...current, [field]: value }));
  const flat = form.type === "appartement";

  async function submit() {
    setPending(true);
    const saved = await saveHome(homeId, {
      ...form,
      // Étage et ascenseur : pour un appartement seulement.
      etage: flat ? form.etage : null,
      ascenseur: flat ? form.ascenseur : null,
    });
    setPending(false);
    setResult(saved);
    if (saved.ok) {
      toast.success(t.saved);
      goBack();
    }
  }

  return (
    <ActionScreen
      title={t.rows[row]}
      lead={t.lead}
      footer={<ActionSubmit label={t.save} onPress={submit} loading={pending} />}
    >
      {result && !result.ok && result.error ? <Notice tone="error">{result.error}</Notice> : null}
      <FicheCard padding={4} gap={3.5}>
        {row === "usage" ? (
          <>
            <ToolField
              label={form.usage === "client" ? m.clientName : `${m.name} ${m.optional}`}
              value={form.nom}
              onChangeText={set("nom")}
              error={errors.nom}
              placeholder={m.examples[form.usage]}
              maxLength={80}
            />
            <RadioGroup
              legend={m.usage}
              options={usages.map((value) => ({
                value,
                label: LOGEMENT_USAGE_TEXTS[value].choice,
              }))}
              value={form.usage}
              onChange={set("usage")}
              error={errors.usage}
            />
          </>
        ) : null}
        {row === "adresse" ? (
          <>
            <ToolField
              label={t.fields.adresse}
              value={form.adresse}
              onChangeText={set("adresse")}
              error={errors.adresse}
              autoComplete="street-address"
              textContentType="fullStreetAddress"
            />
            <FieldPair>
              <ToolField
                label={t.fields.codePostal}
                value={form.code_postal}
                onChangeText={set("code_postal")}
                error={errors.code_postal}
                keyboardType="number-pad"
                autoComplete="postal-code"
                textContentType="postalCode"
                maxLength={5}
                style={styles.half}
              />
              <ToolField
                label={t.fields.ville}
                value={form.ville_nom}
                onChangeText={set("ville_nom")}
                error={errors.ville_nom}
                textContentType="addressCity"
                style={styles.half}
              />
            </FieldPair>
          </>
        ) : null}
        {row === "type" ? (
          <>
            <RadioGroup
              legend={t.fields.type}
              options={options(LOGEMENT_TYPES, t.types)}
              value={form.type as (typeof LOGEMENT_TYPES)[number] | null}
              onChange={set("type")}
              error={errors.type}
            />
            {flat ? (
              <>
                <ToolField
                  label={t.fields.etage}
                  hint={t.fields.etageHint}
                  value={form.etage}
                  onChangeText={set("etage")}
                  error={errors.etage}
                  keyboardType="number-pad"
                  maxLength={2}
                />
                <SwitchCard
                  label={t.fields.ascenseur}
                  value={form.ascenseur}
                  onChange={set("ascenseur")}
                />
              </>
            ) : null}
          </>
        ) : null}
        {row === "surface" ? (
          <FieldPair>
            <ToolField
              label={t.fields.surface}
              value={form.surface_m2}
              onChangeText={set("surface_m2")}
              error={errors.surface_m2}
              keyboardType="number-pad"
              maxLength={4}
              style={styles.half}
            />
            <ToolField
              label={t.fields.pieces}
              value={form.pieces}
              onChangeText={set("pieces")}
              error={errors.pieces}
              keyboardType="number-pad"
              maxLength={2}
              style={styles.half}
            />
          </FieldPair>
        ) : null}
        {row === "annee" ? (
          <ToolField
            label={t.fields.annee}
            hint={t.fields.anneeHint}
            value={form.annee_construction}
            onChangeText={set("annee_construction")}
            error={errors.annee_construction}
            keyboardType="number-pad"
            maxLength={4}
          />
        ) : null}
        {row === "chauffage" ? (
          <RadioGroup
            legend={t.fields.chauffage}
            options={options(LOGEMENT_CHAUFFAGES, t.chauffages)}
            value={form.chauffage as (typeof LOGEMENT_CHAUFFAGES)[number] | null}
            onChange={set("chauffage")}
            error={errors.chauffage}
          />
        ) : null}
        {row === "statut" ? (
          <RadioGroup
            legend={t.fields.statut}
            options={options(LOGEMENT_STATUTS, t.statuts)}
            value={form.statut as (typeof LOGEMENT_STATUTS)[number] | null}
            onChange={set("statut")}
            error={errors.statut}
          />
        ) : null}
      </FicheCard>
    </ActionScreen>
  );
}

const styles = StyleSheet.create({
  half: { flex: 1 },
});
