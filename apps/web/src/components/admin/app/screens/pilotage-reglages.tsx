"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { AdminSectionHeader } from "@/components/admin/admin-tabs";
import { CommercialBonusSettingsForm } from "@/components/admin/commercial-forms";
import { DefaultLeadTargetForm } from "@/components/admin/lead-target-forms";
import { SummaryTile, SummaryTiles } from "@/components/admin/money";
import { PartnerSettingsForm } from "@/components/admin/partner-forms";
import { ClientRatingsSetting } from "@/components/admin/platform-setting";
import { ReceptionCard } from "@/components/admin/reception-card";
import { HelpSettingsForm } from "@/components/admin/help-settings-form";
import { RequestsOpeningForm } from "@/components/admin/requests-opening-form";
import { AddReferenceForm, RenameReferenceForm } from "@/components/admin/reference-forms";
import {
  SettingsCard,
  SettingsChangeLine,
  SettingsLink,
  SettingsNav,
} from "@/components/admin/settings";
import { StaffInviteForm } from "@/components/admin/staff-invite-form";
import { StaffTeam } from "@/components/admin/staff-team";
import { TestCodes } from "@/components/admin/test-codes";
import { LaunchSettingsForm } from "@/components/launch/figures-forms";
import { PageLoading } from "@/components/page-loading";
import { Alert, Button, Card, CardTitle, StatusBadge, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { moveReference, setReferenceActive } from "@/lib/admin/reference-actions";
import { useAdminView } from "../use-admin-view";

/**
 * Écrans des réglages et des listes de l'administration affichés par le navigateur (navigation
 * sans serveur, ADR 0419) : Réglages, Équipe MENAO, listes de métiers, travaux et pièces. Même
 * affichage que les anciennes pages ; les données viennent du cache.
 */

const t = fr.admin.settingsPage;

/**
 * Réglages (F-133, ADR 0284) : tous les réglages de la plateforme au même endroit, avec un
 * sous-menu, la dernière modification de chacun (journal d'audit) ; onglet voisin : l'équipe.
 * Retours d'un enregistrement qui recharge la page : ?fait=objectif, ?fait=lancement.
 */
export function SettingsScreen() {
  const fait = useSearchParams().get("fait");
  const { data: s } = useAdminView("reglages");
  if (s === undefined) return <PageLoading inMain />;
  const c = s.changes;

  return (
    <div className="flex flex-col gap-6">
      <AdminSectionHeader set="settings" current="settings" intro={t.intro} />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="lg:w-56 lg:shrink-0 lg:self-stretch">
          <SettingsNav />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <SettingsCard
            id="plateforme"
            title={t.sections.plateforme}
            lead={t.platformLead}
            change={c.plateforme}
          >
            <ClientRatingsSetting visible={s.ratingsVisible} />
          </SettingsCard>

          <SettingsCard
            id="demandes"
            title={t.sections.demandes}
            lead={fr.admin.leads.settings.lead}
            change={c.demandes}
          >
            <DefaultLeadTargetForm target={s.leadsTarget} saved={fait === "objectif"} />
            <RequestsOpeningForm day={s.requestsOpening.day} sms={s.requestsOpening.sms} />
          </SettingsCard>

          {s.reception && (
            <ReceptionCard
              settings={s.reception.settings}
              state={s.reception.state}
              canEdit
              title={t.sections.accueil}
              footer={<SettingsChangeLine change={c.accueil} />}
            />
          )}

          <HelpSettingsForm meetUrl={s.help.meetUrl} stalledDays={s.help.stalledDays} />

          {s.partners && (
            <SettingsCard
              id="partenaires"
              title={t.sections.partenaires}
              lead={fr.admin.partners.settings.lead}
              change={c.partenaires}
            >
              {(s.partners.montant_demande_centimes === null ||
                s.partners.montant_abonne_centimes === null) && (
                <Alert tone="info">{fr.admin.partners.settings.notSet}</Alert>
              )}
              <PartnerSettingsForm settings={s.partners} />
            </SettingsCard>
          )}

          {s.commercials && (
            <SettingsCard
              id="commerciaux"
              title={t.sections.commerciaux}
              lead={fr.admin.commercialResults.settings.lead}
              change={c.commerciaux}
            >
              {(s.commercials.prime_validation_centimes === null ||
                s.commercials.prime_abonnement_centimes === null) && (
                <Alert tone="info">{fr.admin.commercialResults.settings.notSet}</Alert>
              )}
              <CommercialBonusSettingsForm settings={s.commercials} />
            </SettingsCard>
          )}

          <SettingsCard
            id="lancement"
            title={t.sections.lancement}
            lead={fr.admin.launch.figures.settings.lead}
            change={c.lancement}
          >
            {fait === "lancement" && (
              <Alert tone="success">{fr.admin.launch.figures.settings.saved}</Alert>
            )}
            <LaunchSettingsForm settings={s.launch} />
          </SettingsCard>

          {/* Codes d'essai de l'inscription artisan (lot 82, ADR 0392). */}
          <SettingsCard
            id="essai"
            title={t.sections.essai}
            lead={t.testCodes.lead}
            change={c.essai}
          >
            <TestCodes codes={s.testCodes} accounts={s.testAccounts} />
          </SettingsCard>
        </div>
      </div>
    </div>
  );
}

/**
 * Réglages, onglet « Équipe MENAO » (F-133, ADR 0284) : membres de l'équipe (accès, double
 * authentification, dernière connexion), changement et retrait d'accès, invitation (ADR 0210) et
 * ce que voit chaque accès. Retours : ?fait=acces, ?fait=retrait, ?erreur=1.
 */
export function StaffScreen() {
  const tt = t.team;
  const invite = fr.admin.people.invite;
  const query = useSearchParams();
  const { data } = useAdminView("reglages-equipe");
  if (data === undefined) return <PageLoading inMain />;
  const fait = query.get("fait");
  const erreur = query.get("erreur");
  const { members } = data;
  const admins = members.filter((m) => m.role === "admin").length;
  const verifiers = members.filter((m) => m.role === "verification").length;
  const withMfa = members.filter((m) => m.double_auth).length;
  const pending = members.filter((m) => !m.derniere_connexion).length;

  return (
    <div className="flex flex-col gap-6">
      <AdminSectionHeader
        set="settings"
        current="team"
        intro={t.intro}
        counts={{ team: members.length }}
      />
      {fait === "acces" && <Alert tone="success">{tt.roleChanged}</Alert>}
      {fait === "retrait" && <Alert tone="success">{tt.removed}</Alert>}
      {(erreur || data.error) && <Alert tone="error">{fr.errors.generic}</Alert>}
      <SummaryTiles label={tt.figuresLabel} columns={3}>
        <SummaryTile
          label={tt.members}
          value={String(members.length)}
          hint={tt.membersHint(admins, members.length - admins - verifiers, verifiers)}
        />
        <SummaryTile
          label={tt.mfa}
          value={tt.mfaValue(withMfa, members.length)}
          hint={tt.mfaHint(members.length - withMfa)}
          tone={withMfa < members.length ? "warning" : "default"}
        />
        <SummaryTile label={tt.pending} value={String(pending)} hint={tt.pendingHint(pending)} />
      </SummaryTiles>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <StaffTeam members={members} me={data.me} />
          <Card className="flex flex-col gap-3">
            <CardTitle title={tt.rolesTitle} />
            <dl className="flex flex-col gap-2.5 text-sm">
              {(["admin", "support", "verification"] as const).map((role) => (
                <div key={role} className="flex gap-3">
                  <dt className="w-24 shrink-0 font-semibold">{invite.roles[role]}</dt>
                  <dd className="text-label">{tt.roles[role]}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
        <Card id="inviter" className="flex scroll-mt-24 flex-col gap-4">
          <CardTitle title={invite.title} description={invite.lead} />
          <StaffInviteForm />
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Listes de métiers, travaux et pièces
// ---------------------------------------------------------------------------------------------

const r = fr.admin.references;

type Kind = "metier" | "travail" | "piece";
type Item = { code: string; label: string; active: boolean; artisans?: number; demandes: number };

const iconButton = `inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-30 ${focusRing}`;

/** Une entrée : libellé, code et usage ; monter, descendre, désactiver ou réactiver, renommer. */
function ReferenceRow({
  kind,
  item,
  first,
  last,
}: {
  kind: Kind;
  item: Item;
  first: boolean;
  last: boolean;
}) {
  const meta = [
    r.code(item.code),
    item.artisans === undefined ? null : r.artisans(item.artisans),
    r.demandes(item.demandes),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li
      aria-label={item.label}
      className="flex flex-col gap-2 border-t border-border py-3 first:border-t-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex flex-wrap items-center gap-2">
          <span className={`font-medium ${item.active ? "" : "text-muted-foreground"}`}>
            {item.label}
          </span>
          {!item.active && <StatusBadge tone="neutral">{r.inactive}</StatusBadge>}
        </p>
        <p className="text-xs text-muted-foreground">{meta}</p>
        <details className="group">
          <summary
            aria-label={r.rename(item.label)}
            className="cursor-pointer self-start text-sm font-medium text-primary underline-offset-2 hover:underline"
          >
            {r.renameShort}
          </summary>
          <RenameReferenceForm kind={kind} code={item.code} label={item.label} />
        </details>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <form action={moveReference}>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="code" value={item.code} />
          <input type="hidden" name="direction" value="up" />
          <button
            type="submit"
            disabled={first}
            aria-label={r.up(item.label)}
            className={iconButton}
          >
            <ChevronUp aria-hidden="true" className="size-4" />
          </button>
        </form>
        <form action={moveReference}>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="code" value={item.code} />
          <input type="hidden" name="direction" value="down" />
          <button
            type="submit"
            disabled={last}
            aria-label={r.down(item.label)}
            className={iconButton}
          >
            <ChevronDown aria-hidden="true" className="size-4" />
          </button>
        </form>
        <form action={setReferenceActive}>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="code" value={item.code} />
          <input type="hidden" name="active" value={item.active ? "false" : "true"} />
          <Button type="submit" variant="ghost" size="sm" block={false}>
            {item.active ? r.deactivate : r.activate}
          </Button>
        </form>
      </div>
    </li>
  );
}

function ReferenceList({ kind, items }: { kind: Kind; items: Item[] }) {
  return (
    <ul className="flex flex-col">
      {items.map((item, index) => (
        <ReferenceRow
          key={item.code}
          kind={kind}
          item={item}
          first={index === 0}
          last={index === items.length - 1}
        />
      ))}
    </ul>
  );
}

function Section({ kind, children }: { kind: Kind; children: ReactNode }) {
  return (
    <Card>
      <section aria-labelledby={`liste-${kind}`} className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id={`liste-${kind}`} className="text-lg font-medium">
            {r.sections[kind]}
          </h2>
          <p className="text-sm text-muted-foreground">{r.hints[kind]}</p>
        </div>
        {children}
      </section>
    </Card>
  );
}

/**
 * Listes de métiers, travaux et pièces (F-57, ADR 0052) : ajout, libellé, ordre et activation,
 * journalisés ; jamais de suppression, car les dossiers, les demandes et l'IA en reprennent les codes.
 */
export function ReferencesScreen() {
  const { data } = useAdminView("referentiels");
  if (data === undefined) return <PageLoading inMain />;
  const { refs, ratingsVisible } = data;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {r.title}
        </h1>
        <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{r.intro}</p>
      </div>
      {/* Paramètre de la plateforme rangé dans les Réglages (ADR 0284) : résumé et lien. */}
      <SettingsLink
        section="plateforme"
        title={fr.admin.settings.title}
        summary={fr.admin.settingsPage.summaries.ratings(ratingsVisible)}
      />
      {!refs ? (
        <Alert tone="error">{fr.errors.generic}</Alert>
      ) : (
        <>
          <Section kind="metier">
            <ReferenceList kind="metier" items={refs.metiers} />
            <AddReferenceForm kind="metier" />
          </Section>
          <Section kind="travail">
            <div className="flex flex-col">
              {refs.metiers.map((trade) => {
                const works = refs.travaux.filter((w) => w.metier === trade.code);
                return (
                  <details
                    key={trade.code}
                    className="border-t border-border py-2 first:border-t-0"
                  >
                    <summary className="cursor-pointer py-1 font-medium">
                      {trade.label}
                      <span className="ml-2 text-sm font-normal text-muted-foreground">
                        {r.works(works.length)}
                      </span>
                    </summary>
                    {works.length === 0 ? (
                      <p className="py-2 text-sm text-muted-foreground">{r.noWork}</p>
                    ) : (
                      <ReferenceList kind="travail" items={works} />
                    )}
                  </details>
                );
              })}
            </div>
            <AddReferenceForm
              kind="travail"
              trades={refs.metiers
                .filter((m) => m.active)
                .map(({ code, label }) => ({ code, label }))}
            />
          </Section>
          <Section kind="piece">
            <ReferenceList kind="piece" items={refs.pieces} />
            <AddReferenceForm kind="piece" />
          </Section>
        </>
      )}
    </div>
  );
}
