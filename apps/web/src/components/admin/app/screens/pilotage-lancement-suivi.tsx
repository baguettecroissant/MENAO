"use client";

import { ArrowLeft, Pencil } from "lucide-react";
import { notFound, useSearchParams } from "next/navigation";
import type { ScreenProps } from "@/components/app/screens";
import { LiveRefresh } from "@/components/admin/live-refresh";
import { AcquisitionCodeForm, AcquisitionCodeLink } from "@/components/launch/figures-forms";
import { LaunchFiguresScreen } from "@/components/launch/figures-screen";
import { LaunchHeader } from "@/components/launch/launch-tabs";
import { CommercialPaceForm, PaceSettingsForm } from "@/components/launch/pace-forms";
import { PaceScreen } from "@/components/launch/pace-screen";
import { PageLoading } from "@/components/page-loading";
import {
  Alert,
  ButtonLink,
  Card,
  CardTitle,
  Hint,
  StatusBadge,
  Tag,
  TextLink,
} from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

/**
 * Écrans du suivi du lancement (F-66, lot 2, ADR 0209 ; rythme, F-184, ADR 0381) affichés par le
 * navigateur (navigation sans serveur, ADR 0419) : chiffres en direct, codes de suivi, rythme et
 * ses réglages. Même affichage que les anciennes pages ; les données viennent du cache.
 */

const tl = fr.admin.launch;
const c = tl.codes;
const p = tl.pace;

/**
 * Tables dont un changement relance les chiffres (inscriptions, validations, demandes : un projet
 * naît toujours avec ses demandes) ; changements regroupés sur 15 s, le calcul étant complet.
 */
const LIVE_TABLES = ["artisans", "requests"] as const;
const LIVE_DEBOUNCE_MS = 15_000;

/**
 * Onglet « Chiffres » du lancement (F-66, lot 2, ADR 0209) : chiffres en direct calculés en base
 * sur les vraies données de MENAO, face aux cibles importées avec le plan ; actualisés à chaque
 * inscription, validation ou demande (sinon chaque minute : la page du serveur renvoie alors la
 * vue au cache). Réglages des chiffres : page Réglages (ADR 0284).
 */
export function LaunchFiguresTabScreen() {
  const { data } = useAdminView("lancement-chiffres");
  if (data === undefined) return <PageLoading inMain />;
  return (
    <div className="flex flex-col gap-6">
      <LaunchHeader
        current="chiffres"
        intro={tl.figures.intro}
        aside={
          <LiveRefresh
            renderedAt={data.renderedAt}
            channel="admin:lancement"
            tables={LIVE_TABLES}
            debounceMs={LIVE_DEBOUNCE_MS}
          />
        }
      />
      {data.figures ? (
        // Deux colonnes sur un grand écran (ADR 0422) ; le chiffre héros et la couverture gardent
        // toute la largeur.
        <div className="grid items-start gap-6 min-[1800px]:grid-cols-2">
          <LaunchFiguresScreen figures={data.figures} coverage={data.coverage} />
        </div>
      ) : (
        <Alert tone="error">{tl.figures.error}</Alert>
      )}
    </div>
  );
}

/**
 * Codes de suivi /p/<code> (F-66, lot 2, ADR 0209) : un code par support (publicité, flyers,
 * salon, code personnel d'un associé) pour attribuer les inscriptions d'artisans. Liste (canal,
 * responsable, état, inscrits et validés, lien d'inscription à copier et QR code), puis création
 * d'un code. Le code est définitif ; le reste se modifie sur sa page.
 */
export function LaunchCodesScreen() {
  const query = useSearchParams();
  const { data } = useAdminView("lancement-codes");
  if (data === undefined) return <PageLoading inMain />;
  const done = query.get("fait");
  const doneMessage =
    done === "code-cree" ? c.done.cree : done === "code-modifie" ? c.done.modifie : null;

  return (
    <div className="flex flex-col gap-6">
      <LaunchHeader current="codes" intro={c.intro} />
      {doneMessage && <Alert tone="success">{doneMessage}</Alert>}
      <Hint>{c.help}</Hint>

      <section aria-labelledby="codes-suivi" className="flex flex-col gap-3">
        <h2 id="codes-suivi" className="text-lg font-medium">
          {c.listLabel}
        </h2>
        {data.codes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{c.empty}</p>
        ) : (
          <ul
            aria-label={c.listLabel}
            className="divide-y divide-border rounded-card border border-border bg-surface shadow-card"
          >
            {data.codes.map((code) => (
              <li
                key={code.id}
                className="flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-start lg:gap-6"
              >
                <div className="flex min-w-0 flex-col gap-1.5 lg:w-80 lg:shrink-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-medium break-all">{code.code}</span>
                    <StatusBadge tone={code.active ? "success" : "neutral"}>
                      {code.active ? c.active : c.inactive}
                    </StatusBadge>
                  </span>
                  <span className="text-sm">{code.libelle}</span>
                  <span className="flex flex-wrap gap-1.5">
                    <Tag tone="neutral">{tl.channels[code.canal]}</Tag>
                    <Tag tone="neutral">{code.member_nom ?? c.noMember}</Tag>
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {c.counts(code.inscrits, code.valides)}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <AcquisitionCodeLink code={code.code} link={code.link} qr={code.qr} />
                </div>
                <ButtonLink
                  href={`/admin/lancement/codes/${code.id}` as AnyRoute}
                  variant="ghost"
                  size="sm"
                  aria-label={c.edit(code.code)}
                  className="self-start"
                >
                  <Pencil aria-hidden="true" className="size-4" />
                  {c.editShort}
                </ButtonLink>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card className="flex flex-col gap-4 lg:max-w-3xl">
        <CardTitle title={c.newTitle} description={c.newLead} />
        <AcquisitionCodeForm members={data.members} />
      </Card>
    </div>
  );
}

/**
 * Modification d'un code de suivi (F-66, lot 2, ADR 0209) : libellé, canal, responsable et état ;
 * le code lui-même est définitif (imprimé sur les supports). Son lien et son QR code au-dessus.
 */
export function LaunchCodeScreen({ params }: ScreenProps) {
  const { data } = useAdminView("lancement-codes-fiche", params.id);
  if (data === undefined) return <PageLoading inMain />;
  if (data === null) notFound();
  const { code } = data;

  return (
    <div className="flex flex-col gap-6">
      <TextLink
        href={"/admin/lancement/codes" as AnyRoute}
        className="inline-flex items-center gap-1 self-start text-sm"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {c.back}
      </TextLink>
      <div className="flex flex-col gap-2">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem] break-all">
          {c.editTitle(code.code)}
        </h1>
        <p className="text-sm text-muted-foreground">{c.editLead}</p>
      </div>
      <Card className="flex flex-col gap-4 lg:max-w-3xl">
        <AcquisitionCodeLink code={code.code} link={data.link} qr={data.qr} />
      </Card>
      <Card className="flex flex-col gap-4 lg:max-w-3xl">
        <AcquisitionCodeForm code={code} members={data.members} />
      </Card>
    </div>
  );
}

/**
 * Onglet « Rythme » du lancement (F-184, lot 78, ADR 0381) : retard ou avance sur l'objectif
 * commun, projection au rythme récent, courbe, canaux des validés et conseillers de la semaine avec
 * leur état.
 */
export function LaunchPaceScreen() {
  const query = useSearchParams();
  const { data } = useAdminView("lancement-rythme");
  if (data === undefined) return <PageLoading inMain />;
  return (
    <div className="flex flex-col gap-6">
      <LaunchHeader current="rythme" intro={p.intro} />
      {query.get("fait") === "reglages" && <Alert tone="success">{p.settings.saved}</Alert>}
      {data.pace ? (
        <PaceScreen pace={data.pace} figures={data.figures} />
      ) : (
        <Alert tone="error">{p.errors.unavailable}</Alert>
      )}
    </div>
  );
}

/**
 * Réglages du rythme (F-184, lot 78, ADR 0381) : objectif commun et ses dates, rythme par
 * conseiller, repère et suivi ; objectifs propres de certains conseillers (temps partiel…).
 */
export function LaunchPaceSettingsScreen() {
  const s = p.settings;
  const query = useSearchParams();
  const { data } = useAdminView("lancement-rythme-reglages");
  if (data === undefined) return <PageLoading inMain />;
  const { pace } = data;
  const own = pace?.conseillers.filter((m) => m.rythme_semaine !== null) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <LaunchHeader current="rythme" intro={s.intro} />
      <div className="flex flex-col gap-1">
        <TextLink href={"/admin/lancement/rythme" as AnyRoute} className="self-start text-sm">
          ← {s.back}
        </TextLink>
        <h2 className="font-display text-2xl font-bold tracking-tight">{s.title}</h2>
      </div>
      {!pace ? (
        <Alert tone="error">{p.errors.unavailable}</Alert>
      ) : (
        <>
          <PaceSettingsForm
            settings={{
              objectif_valides: pace.settings.objectif_valides,
              debut: pace.settings.debut,
              fin: pace.settings.fin,
              rythme_semaine: pace.settings.rythme_semaine,
              rythme_demarrage: pace.settings.rythme_demarrage,
              semaines_demarrage: pace.settings.semaines_demarrage,
              repere_visites_jour: pace.settings.repere_visites_jour,
              email_lundi: pace.settings.email_lundi,
              classement_visible: pace.settings.classement_visible,
              alerte_retard: pace.settings.alerte_retard,
            }}
          />
          <Card id="objectifs-propres" className="flex scroll-mt-24 flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-lg font-bold tracking-tight">{s.own.title}</h2>
              <p className="text-[0.9375rem] text-label">{s.own.lead}</p>
            </div>
            {query.get("fait") === "objectif" && <Alert tone="success">{s.own.saved}</Alert>}
            {own.length === 0 ? (
              <p className="text-sm text-muted-foreground">{s.own.none}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-input border border-border">
                {own.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:justify-between"
                  >
                    <span className="font-semibold">{m.nom}</span>
                    <span className="text-sm text-label">
                      {s.own.current(m.rythme_semaine!, m.rythme_raison)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <CommercialPaceForm
              commercials={pace.conseillers.map((m) => ({ id: m.id, nom: m.nom }))}
            />
          </Card>
          <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">{s.legal}</p>
        </>
      )}
    </div>
  );
}
