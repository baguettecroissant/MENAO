"use client";

import { TEAM_ROLES, type MemberChantier, type TeamRole } from "@menao/core";
import { useActionState, useEffect, useState } from "react";
import { Alert, Button, Field, Select, SelectField } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import {
  inviteTeamMember,
  loadMemberChantiers,
  saveMemberChantiers,
  updateTeamMember,
} from "@/lib/artisan/team-actions";
import { keepInput } from "@/lib/keep-input";
import { reachAction } from "@/lib/reach-server";

const t = fr.pro.team;

/** Invitation d'un membre (F-89, ADR 0240) : prénom, nom, e-mail et rôle. */
export function TeamInviteForm() {
  const [state, action, pending] = useActionState(reachAction(inviteTeamMember), initialFormState);
  const errors = state.fieldErrors ?? {};
  // Après l'envoi, formulaire vide pour l'invitation suivante.
  const v = state.success ? undefined : state.values;
  const k = state.success ?? "";
  return (
    <form action={action} onSubmit={keepInput(action)} noValidate className="flex flex-col gap-4">
      {state.success && <Alert tone="success">{state.success}</Alert>}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          key={`first-${k}`}
          label={t.invite.firstName}
          name="firstName"
          defaultValue={v?.firstName}
          maxLength={100}
          autoComplete="off"
          errors={errors.firstName}
          required
        />
        <Field
          key={`last-${k}`}
          label={t.invite.lastName}
          name="lastName"
          defaultValue={v?.lastName}
          maxLength={100}
          autoComplete="off"
          errors={errors.lastName}
          required
        />
      </div>
      <Field
        key={`email-${k}`}
        label={t.invite.email}
        name="email"
        type="email"
        defaultValue={v?.email}
        autoComplete="off"
        errors={errors.email}
        required
      />
      <SelectField
        key={`role-${k}`}
        id="team-role"
        label={t.invite.role}
        name="role"
        defaultValue={v?.role || "ouvrier"}
        errors={errors.role}
        required
      >
        {TEAM_ROLES.map((role) => (
          <option key={role} value={role}>
            {t.roles[role]}
          </option>
        ))}
      </SelectField>
      <Button type="submit" disabled={pending} className="sm:w-auto sm:self-start sm:px-6">
        {t.invite.submit}
      </Button>
    </form>
  );
}

/** Actions du patron sur un membre : rôle, suspension ou réactivation, retrait (confirmé). */
export function TeamMemberActions({
  userId,
  name,
  role,
  suspended,
  invited = false,
}: {
  userId: string;
  name: string;
  role: TeamRole;
  suspended: boolean;
  /** Invitation pas encore acceptée : « Renvoyer l'invitation » (F-267). */
  invited?: boolean;
}) {
  const [state, action, pending] = useActionState(reachAction(updateTeamMember), initialFormState);
  const [confirming, setConfirming] = useState(false);
  const [chantiersOpen, setChantiersOpen] = useState(false);
  const hidden = (
    <>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="name" value={name} />
    </>
  );
  return (
    <div className="flex flex-col gap-2">
      {pending ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t.actions.saving}
        </p>
      ) : (
        <>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          {state.success && <Alert tone="success">{state.success}</Alert>}
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <form action={action} className="min-w-40">
          {hidden}
          <input type="hidden" name="intent" value="role" />
          <Select
            key={role}
            name="role"
            aria-label={t.actions.role(name)}
            defaultValue={role}
            disabled={pending}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
          >
            {TEAM_ROLES.map((r) => (
              <option key={r} value={r}>
                {t.roles[r]}
              </option>
            ))}
          </Select>
        </form>
        {invited && (
          <form action={action}>
            {hidden}
            <input type="hidden" name="intent" value="resend" />
            <Button type="submit" variant="secondary" block={false} disabled={pending}>
              {t.actions.resend}
            </Button>
          </form>
        )}
        {!suspended && (
          <Button
            type="button"
            variant="secondary"
            block={false}
            aria-expanded={chantiersOpen}
            onClick={() => setChantiersOpen((open) => !open)}
          >
            {t.chantiers.open}
          </Button>
        )}
        <form action={action}>
          {hidden}
          <input type="hidden" name="intent" value={suspended ? "reactivate" : "suspend"} />
          <Button type="submit" variant="secondary" block={false} disabled={pending}>
            {suspended ? t.actions.reactivate : t.actions.suspend}
          </Button>
        </form>
        {!confirming && (
          <Button
            type="button"
            variant="danger-text"
            block={false}
            disabled={pending}
            onClick={() => setConfirming(true)}
          >
            {t.actions.remove}
          </Button>
        )}
      </div>
      {chantiersOpen && !suspended && (
        <MemberChantiers userId={userId} name={name} onClose={() => setChantiersOpen(false)} />
      )}
      {confirming && (
        <form
          action={action}
          className="flex flex-col gap-2 rounded-input border border-danger/30 bg-danger-soft p-3"
        >
          {hidden}
          <input type="hidden" name="intent" value="remove" />
          <p className="text-sm text-foreground">{t.actions.confirmRemove(name)}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="danger" block={false} disabled={pending}>
              {t.actions.remove}
            </Button>
            <Button
              type="button"
              variant="secondary"
              block={false}
              onClick={() => setConfirming(false)}
            >
              {t.actions.cancel}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

/**
 * Chantiers d'un membre, cochés depuis sa ligne de « Mon équipe » (F-267) : plus besoin d'ouvrir
 * chaque chantier. Liste lue à l'ouverture ; la base attribue, retire et prévient le membre.
 */
function MemberChantiers({
  userId,
  name,
  onClose,
}: {
  userId: string;
  name: string;
  onClose: () => void;
}) {
  const [chantiers, setChantiers] = useState<MemberChantier[] | null | undefined>(undefined);
  const [state, action, pending] = useActionState(
    reachAction(saveMemberChantiers),
    initialFormState,
  );
  useEffect(() => {
    let active = true;
    loadMemberChantiers(userId)
      .then((list) => active && setChantiers(list))
      .catch(() => active && setChantiers(null));
    return () => {
      active = false;
    };
  }, [userId]);
  return (
    <form
      action={action}
      onSubmit={keepInput(action)}
      className="flex flex-col gap-3 rounded-input border border-border bg-background p-3"
    >
      <input type="hidden" name="userId" value={userId} />
      <p className="text-sm font-semibold">{t.chantiers.title(name)}</p>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
      {chantiers === undefined ? (
        <p className="text-sm text-muted-foreground" role="status">
          {t.chantiers.loading}
        </p>
      ) : chantiers === null ? (
        <Alert tone="error">{t.chantiers.error}</Alert>
      ) : chantiers.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.chantiers.empty}</p>
      ) : (
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{t.chantiers.title(name)}</legend>
          {chantiers.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="chantierIds"
                value={c.id}
                defaultChecked={c.assigned}
                className="size-4 accent-primary"
              />
              <span>{[c.title, c.city].filter(Boolean).join(" · ")}</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-2">
        {chantiers && chantiers.length > 0 && (
          <Button type="submit" block={false} disabled={pending}>
            {t.chantiers.save}
          </Button>
        )}
        <Button type="button" variant="secondary" block={false} onClick={onClose}>
          {t.chantiers.close}
        </Button>
      </div>
    </form>
  );
}
