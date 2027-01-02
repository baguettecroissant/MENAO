"use client";

import {
  ACQUISITION_CHANNELS,
  AD_CAMPAIGN_STATUSES,
  COMMERCIAL_SECTORS,
  formatEurosInput,
  type TowerCampaign,
} from "@menao/core";
import { useActionState } from "react";
import {
  Alert,
  Button,
  ButtonLink,
  CheckboxField,
  Field,
  FieldError,
  SelectField,
  inputClasses,
} from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  saveAdCampaign,
  saveAdSpend,
  saveTowerSettings,
  syncAds,
} from "@/lib/admin/control-tower-actions";
import { initialFormState, type FormState } from "@/lib/auth/form";
import type { AnyRoute } from "@/lib/route";

const t = fr.admin.tower;
const channels = fr.admin.launch.channels;

/** Clé d'un formulaire : réaffiché avec les valeurs renvoyées après une erreur. */
const formKey = (state: FormState) => JSON.stringify(state.values ?? {});

/**
 * Campagne d'une case (F-221, ADR 0420) : création avec son code de lien (définitif), ou
 * modification du reste. `preset` : case proposée pour une nouvelle campagne.
 */
export function CampaignForm({
  campaign,
  preset,
  trades,
  back,
  cancelHref,
}: {
  campaign?: TowerCampaign;
  preset?: { trade: string; sector: number };
  trades: readonly { code: string; label: string }[];
  /** Paramètres d'adresse du retour (case, vue, mois). */
  back: string;
  cancelHref?: string;
}) {
  const [state, action, pending] = useActionState(saveAdCampaign, initialFormState);
  const errors = state.fieldErrors ?? {};
  const v = state.values;
  const f = t.campaigns.fields;
  return (
    <form key={formKey(state)} action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="retour" value={back} />
      {campaign && <input type="hidden" name="id" value={campaign.id} />}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={f.name}
          name="nom"
          hint={f.nameHint}
          defaultValue={v?.nom ?? campaign?.name ?? ""}
          maxLength={80}
          autoComplete="off"
          errors={errors.nom}
          required
        />
        {campaign ? (
          <Field label={f.code} name="code" defaultValue={campaign.code} readOnly />
        ) : (
          <Field
            label={f.code}
            name="code"
            hint={f.codeHint}
            defaultValue={v?.code ?? ""}
            maxLength={32}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            errors={errors.code}
            required
          />
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label={f.trade}
          name="metier"
          defaultValue={v?.metier ?? campaign?.trade ?? preset?.trade ?? ""}
          errors={errors.metier}
          required
        >
          <option value="" disabled>
            {f.trade}
          </option>
          {trades.map((trade) => (
            <option key={trade.code} value={trade.code}>
              {trade.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={f.sector}
          name="secteur"
          defaultValue={v?.secteur ?? String(campaign?.sector ?? preset?.sector ?? "")}
          errors={errors.secteur}
          required
        >
          <option value="" disabled>
            {f.sector}
          </option>
          {COMMERCIAL_SECTORS.map((sector) => (
            <option key={sector.number} value={sector.number}>
              {sector.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={f.channel}
          name="canal"
          defaultValue={v?.canal ?? campaign?.channel ?? "google"}
          errors={errors.canal}
          required
        >
          {ACQUISITION_CHANNELS.map((channel) => (
            <option key={channel} value={channel}>
              {channels[channel]}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={f.budget}
          name="budget"
          inputMode="decimal"
          defaultValue={v?.budget ?? (campaign ? formatEurosInput(campaign.dailyBudget) : "")}
          autoComplete="off"
          errors={errors.budget}
          required
        />
        <SelectField
          label={f.status}
          name="statut"
          defaultValue={v?.statut ?? campaign?.status ?? "active"}
          errors={errors.statut}
          required
        >
          {AD_CAMPAIGN_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t.campaigns.statuses[status]}
            </option>
          ))}
        </SelectField>
      </div>
      <Field
        label={f.link}
        name="lien"
        type="url"
        hint={f.linkHint}
        defaultValue={v?.lien ?? campaign?.link ?? ""}
        maxLength={500}
        autoComplete="off"
        errors={errors.lien}
      />
      <Field
        label={f.externalId}
        name="regie"
        inputMode="numeric"
        hint={f.externalIdHint}
        defaultValue={v?.regie ?? campaign?.externalId ?? ""}
        maxLength={25}
        autoComplete="off"
        errors={errors.regie}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="tour-notes" className="text-sm font-semibold text-foreground">
          {f.notes}
        </label>
        <textarea
          id="tour-notes"
          name="notes"
          rows={2}
          maxLength={1000}
          defaultValue={v?.notes ?? campaign?.notes ?? ""}
          aria-invalid={errors.notes?.length ? true : undefined}
          className={`${inputClasses} py-3`}
        />
        {errors.notes?.length ? <FieldError>{errors.notes[0]}</FieldError> : null}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" block={false} disabled={pending}>
          {pending ? t.campaigns.saving : t.campaigns.save}
        </Button>
        {cancelHref && (
          <ButtonLink href={cancelHref as AnyRoute} variant="ghost" scroll={false}>
            {t.campaigns.cancel}
          </ButtonLink>
        )}
      </div>
    </form>
  );
}

/**
 * Dépenses d'un jour, une ligne par campagne. Un champ vide n'est pas modifié ; la saisie déjà
 * faite pour le jour proposé est rappelée sous le champ.
 */
export function SpendForm({
  campaigns,
  defaultDay,
  maxDay,
  back,
  empty = t.spend.none,
}: {
  /** Campagnes à saisir à la main (pas celles relevées chez Meta). */
  campaigns: readonly TowerCampaign[];
  /** Jour proposé (la veille). */
  defaultDay: string;
  maxDay: string;
  back: string;
  /** Texte montré quand il n'y a rien à saisir. */
  empty?: string;
}) {
  const [state, action, pending] = useActionState(saveAdSpend, initialFormState);
  const errors = state.fieldErrors ?? {};
  const v = state.values;
  if (campaigns.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <form key={formKey(state)} action={action} noValidate className="flex flex-col gap-3">
      <input type="hidden" name="retour" value={back} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Field
        label={t.spend.day}
        name="jour"
        type="date"
        defaultValue={v?.jour ?? defaultDay}
        max={maxDay}
        errors={errors.jour}
        required
      />
      <ul className="flex flex-col gap-2">
        {campaigns.map((campaign) => {
          const name = `depense:${campaign.id}`;
          const entered = campaign.days.find((d) => d.day === defaultDay);
          return (
            <li key={campaign.id} className="flex flex-col gap-1">
              <div className="flex items-center gap-3">
                <label htmlFor={name} className="min-w-0 flex-1 truncate text-sm font-semibold">
                  <span className="sr-only">{t.spend.amount(campaign.name)}</span>
                  <span aria-hidden="true">{campaign.name}</span>
                </label>
                <span className="relative w-32 shrink-0">
                  <input
                    id={name}
                    name={name}
                    inputMode="decimal"
                    autoComplete="off"
                    defaultValue={v?.[name] ?? ""}
                    aria-invalid={errors[name]?.length ? true : undefined}
                    className={`${inputClasses} min-h-10 pr-8 text-right tabular-nums`}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
                  >
                    €
                  </span>
                </span>
              </div>
              {entered && (
                <p className="text-right text-xs text-muted-foreground">
                  {t.spend.entered(t.euros(entered.spend))}
                </p>
              )}
              {errors[name]?.length ? <FieldError>{errors[name][0]}</FieldError> : null}
            </li>
          );
        })}
      </ul>
      <Button type="submit" variant="secondary" size="sm" block={false} disabled={pending}>
        {pending ? t.campaigns.saving : t.spend.save}
      </Button>
    </form>
  );
}

/** Réglages de la tour : priorité au moins servi, plafond par artisan, coût de référence. */
export function TowerSettingsForm({
  priority,
  spendCap,
  requestCost,
  localRadiusKm,
  back,
}: {
  priority: boolean;
  spendCap: number;
  requestCost: number;
  localRadiusKm: number;
  back: string;
}) {
  const [state, action, pending] = useActionState(saveTowerSettings, initialFormState);
  const errors = state.fieldErrors ?? {};
  const v = state.values;
  const s = t.settings;
  return (
    <form key={formKey(state)} action={action} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="retour" value={back} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <div className="flex flex-col gap-1.5">
        <CheckboxField name="priorite" defaultChecked={priority}>
          {s.priority}
        </CheckboxField>
        <p className="text-sm text-muted-foreground">{s.priorityHint}</p>
      </div>
      <Field
        label={s.local}
        name="rayon"
        inputMode="numeric"
        hint={s.localHint}
        defaultValue={v?.rayon ?? String(localRadiusKm)}
        autoComplete="off"
        errors={errors.rayon}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={s.cap}
          name="plafond"
          inputMode="decimal"
          hint={s.capHint}
          defaultValue={v?.plafond ?? formatEurosInput(spendCap)}
          autoComplete="off"
          errors={errors.plafond}
          required
        />
        <Field
          label={s.cost}
          name="cout"
          inputMode="decimal"
          hint={s.costHint}
          defaultValue={v?.cout ?? formatEurosInput(requestCost)}
          autoComplete="off"
          errors={errors.cout}
          required
        />
      </div>
      <Button type="submit" block={false} disabled={pending} className="self-start">
        {pending ? t.campaigns.saving : s.save}
      </Button>
    </form>
  );
}

/** « Relever maintenant » : lit tout de suite les dépenses chez Meta (ADR 0424). */
export function SyncNowForm({ back }: { back: string }) {
  const [state, action, pending] = useActionState(syncAds, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="retour" value={back} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Button
        type="submit"
        variant="secondary"
        size="sm"
        block={false}
        disabled={pending}
        className="self-start"
      >
        {pending ? t.sync.running : t.sync.run}
      </Button>
    </form>
  );
}
