"use client";

import {
  adminReviewChecklist,
  documentIsValid,
  parisToday,
  requiredDocumentTypes,
} from "@menao/core";
import { UserPlus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound, useSearchParams } from "next/navigation";
import { PillTabs } from "@/components/admin/admin-tabs";
import { ReadOnlyBanner } from "@/components/admin/read-only";
import type { ScreenProps } from "@/components/app/screens";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDay, formatDayTime } from "@/lib/format";
import { DocumentsSection } from "@/app/admin/(app)/artisans/[id]/documents-section";
import { DecisionForm } from "@/app/admin/(app)/artisans/[id]/review-forms";
import { adminRefreshRge, verifyCertification } from "@/lib/admin/actions";
import { SplitView, useListBeside } from "../split-view";
import { useAdminView } from "../use-admin-view";
import {
  CertificationRgeHint,
  Section,
  dateTime,
  day,
  type ArtisanView,
} from "./artisans-fiche-parts";
import { ActivityTab, AccountTab, CompanyTab } from "./artisans-fiche-tabs";

/**
 * Fiche d'un artisan (ADR 0285, 0286), affichée par le navigateur (navigation sans serveur,
 * ADR 0419) : en-tête, puis quatre onglets selon le rôle. `onglet` et `rge` (retour de la
 * relecture de l'annuaire RGE) sont lus dans l'adresse : ils ne changent que l'affichage.
 */

const t = fr.admin.detail;
const ARTISAN_TABS = ["verification", "entreprise", "activite", "compte"] as const;
type ArtisanTab = (typeof ARTISAN_TABS)[number];
const sc = fr.admin.spotChecks;
const month = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const docT = fr.pro.onboarding.documents;
type RgeStatus = keyof typeof t.rgeStatus;

export function ArtisanScreen({ params }: ScreenProps) {
  const list = useListBeside("artisans", "/admin/artisans");
  return (
    <SplitView
      wide={list.wide}
      title={fr.admin.nav.artisans}
      allHref={list.href}
      activeId={params.id ?? ""}
      items={list.view?.rows.map((row) => ({
        id: row.id,
        href: `/admin/artisans/${row.id}`,
        title: row.name,
        detail: row.detail,
      }))}
    >
      <ArtisanFiche params={params} />
    </SplitView>
  );
}

/** Fiche d'un artisan ; sur un grand écran, la liste des dossiers reste à sa gauche (ADR 0422). */
function ArtisanFiche({ params }: ScreenProps) {
  const search = useSearchParams();
  const { data: view } = useAdminView("artisans-fiche", params.id);
  if (view === undefined) return <PageLoading inMain />;
  if (view === null) notFound();
  const rge = search.get("rge") ?? "";
  return (
    <ArtisanSheet
      view={view}
      onglet={search.get("onglet")}
      rgeStatus={Object.hasOwn(t.rgeStatus, rge) ? (rge as RgeStatus) : null}
    />
  );
}

function ArtisanSheet({
  view,
  onglet,
  rgeStatus,
}: {
  view: ArtisanView;
  onglet: string | null;
  rgeStatus: RgeStatus | null;
}) {
  const { role, artisan, charter, prepared, menaoScore, lead } = view;
  // Accès (ADR 0286) : l'admin voit tout ; le support consulte sans agir (ni documents, ni
  // décision, ni argent) ; la vérification traite le dossier (onglets Vérification et Entreprise).
  const isAdmin = role === "admin";
  const readOnly = role === "support";

  const docs = view.documents;
  const urlByPath = new Map<string | null, string | null>(Object.entries(view.urlByPath));
  const reviewerName = (userId: string | null) => (userId ? (view.deciders[userId] ?? null) : null);
  const today = parisToday();
  const rgeList = view.rge.map((r) => ({
    ...r,
    certificate: r.nom_certificat,
    endsOn: r.date_fin,
  }));
  const label = (ref: { code: string; label: string }[], code: string) =>
    ref.find((r) => r.code === code)?.label ?? code;
  const pending = artisan.status === "en_verification";
  // Documents examinables : dossier en vérification, ou renouvellement d'un artisan validé/suspendu.
  const reviewable = pending || artisan.status === "valide" || artisan.status === "suspendu";
  // Sans la décennale pour un artisan « non soumis » (ADR 0116), comme le contrôle de la base.
  const allDocsValid = requiredDocumentTypes({
    decennaleExempt: artisan.decennaleExempt,
  }).every((type) => {
    const d = docs.find((x) => x.type === type && x.status === "valide");
    return (
      d?.status === "valide" &&
      documentIsValid(type, {
        status: d.status,
        dateEmission: d.date_emission,
        dateFin: d.date_fin,
      })
    );
  });
  const name = artisan.nomCommercial ?? artisan.raisonSociale ?? artisan.siret ?? artisan.id;
  // « Ce qui reste à vérifier » (ADR 0133) : mêmes règles que le dossier (`@menao/core`).
  const checklist = adminReviewChecklist({
    documents: docs,
    decennaleExempt: artisan.decennaleExempt,
    validated: artisan.status === "valide" || artisan.status === "suspendu",
    certifications: view.certifications,
    siretVerified: artisan.sireneCheckedAt !== null,
    sireneActive: artisan.sireneActive,
    charterSigned: charter !== null,
  });
  const checklistItems = [
    checklist.pendingDocuments > 0 && t.checklist.pendingDocuments(checklist.pendingDocuments),
    checklist.refusedDocuments > 0 && t.checklist.refusedDocuments(checklist.refusedDocuments),
    checklist.missingDocuments > 0 && t.checklist.missingDocuments(checklist.missingDocuments),
    checklist.pendingCertifications > 0 &&
      t.checklist.pendingCertifications(checklist.pendingCertifications),
    checklist.siret === "unchecked" && t.checklist.siretUnchecked,
    checklist.siret === "inactive" && t.checklist.siretInactive,
    !checklist.charterSigned && t.checklist.charterMissing,
  ].filter((item): item is string => Boolean(item));
  // Quatre onglets (ADR 0285) : la vérification tant que le dossier est en attente ou qu'un
  // document (renouvellement) ou une certification attend l'équipe, sinon l'activité.
  const awaitingReview = checklist.pendingDocuments > 0 || checklist.pendingCertifications > 0;
  // Onglets selon l'accès (ADR 0286) : la vérification n'a ni Activité ni Compte, le support pas
  // le Compte (actions sur la connexion).
  const tabs = ARTISAN_TABS.filter((key) =>
    role === "verification"
      ? key === "verification" || key === "entreprise"
      : role === "support"
        ? key !== "compte"
        : true,
  );
  const tab: ArtisanTab =
    tabs.find((key) => key === onglet) ??
    (role === "verification" || (!readOnly && (pending || rgeStatus || awaitingReview))
      ? "verification"
      : "activite");
  const base = `/admin/artisans/${artisan.id}`;
  const sub = view.subscription;
  // Repères de l'en-tête : objectif et abonnement pour l'admin, score aussi pour le support.
  const summary = [
    role !== "verification" && {
      label: t.summary.score,
      value: menaoScore ? `${menaoScore.score} / 100` : "—",
    },
    isAdmin && {
      label: t.summary.leads,
      value:
        lead && lead.progress.target !== null
          ? t.summary.leadsValue(lead.progress.received, lead.progress.target)
          : "—",
    },
    isAdmin && {
      label: t.summary.subscription,
      value: sub
        ? `${sub.planName ?? sub.planCode} · ${t.subscriptionStatus[sub.status as keyof typeof t.subscriptionStatus] ?? sub.status}`
        : t.noSubscription,
    },
    { label: t.summary.signedUp, value: formatDay(artisan.createdAt) },
  ].filter((item) => item !== false);

  const documentsSection = (
    <Section id="documents" title={t.documents}>
      <DocumentsSection
        documents={docs}
        urlByPath={urlByPath}
        reviewable={reviewable}
        artisanId={artisan.id}
        decennaleExempt={artisan.decennaleExempt}
        company={{
          name: artisan.raisonSociale,
          siret: artisan.siret,
          signer: charter?.signer_name ?? null,
          address:
            [artisan.adresseLigne, artisan.adresseCodePostal, artisan.adresseCommune]
              .filter(Boolean)
              .join(" ") || null,
        }}
        declaredTrades={view.trades}
        tradeLabel={(code) => label(view.tradeRef, code)}
        reviewerName={reviewerName}
      />
    </Section>
  );
  const decisionSection = (
    <Section id="decision" title={t.decision}>
      {pending ? (
        <DecisionForm artisanId={artisan.id} canValidate={allDocsValid} />
      ) : (
        <p>{t.decisionNotPending}</p>
      )}
    </Section>
  );

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/artisans"
        className="inline-flex items-center gap-1 self-start rounded-md text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        ← {t.back}
      </Link>
      {/* En-tête (ADR 0284 → 0285) : l'essentiel de l'artisan, puis les quatre onglets de la fiche. */}
      <div className="sticky top-16 z-20 -mx-4 flex flex-col gap-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft font-display text-lg font-bold text-primary-strong"
          >
            {name.slice(0, 1).toUpperCase()}
          </span>
          <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2.25rem]">{name}</h1>
          <span
            className={`inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-xs font-bold ${
              pending ? "bg-warning-soft text-warning" : "bg-primary-soft text-primary-strong"
            }`}
          >
            {(artisan.status === "suspendu" &&
              t.suspensionReasons[artisan.suspensionReason as keyof typeof t.suspensionReasons]) ||
              fr.admin.status[artisan.status]}
          </span>
          {artisan.siret && (
            <span className="font-mono text-sm text-muted-foreground">{artisan.siret}</span>
          )}
          {pending && !readOnly && (
            <Link
              href={`${base}?onglet=verification#decision` as Route}
              className="ml-auto inline-flex min-h-10 items-center rounded-pill bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none lg:hidden"
            >
              {t.decide}
            </Link>
          )}
        </div>
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {summary.map((item) => (
            <div key={item.label} className="flex flex-col">
              <dt className="text-[0.75rem] font-semibold text-muted-foreground">{item.label}</dt>
              <dd className="font-semibold">{item.value}</dd>
            </div>
          ))}
        </dl>
        <PillTabs
          label={t.tabs.label}
          current={tab}
          tabs={tabs.map((key) => ({
            key,
            href: `${base}?onglet=${key}`,
            label: t.tabs[key],
            count:
              key === "verification" && pending && !readOnly ? checklistItems.length : undefined,
          }))}
        />
      </div>
      {prepared && (
        <section className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <UserPlus aria-hidden="true" className="size-5" />
            <Link
              href={`/admin/commerciaux/${prepared.commercial_id}` as Route}
              className="flex-1 font-semibold hover:underline"
            >
              {fr.commercialField.admin.prepared.title(prepared.commercial)}
            </Link>
            <span className="rounded-chip bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary-strong">
              {fr.commercialField.admin.prepared.code(prepared.code)}
            </span>
          </div>
          <ul className="flex flex-col gap-0.5 text-label">
            <li>{fr.commercialField.admin.prepared.created(formatDayTime(prepared.created_at))}</li>
            {prepared.opened_at && (
              <li>{fr.commercialField.admin.prepared.opened(formatDayTime(prepared.opened_at))}</li>
            )}
            {prepared.converted_at && (
              <li>
                {fr.commercialField.admin.prepared.converted(formatDayTime(prepared.converted_at))}
              </li>
            )}
          </ul>
        </section>
      )}
      {readOnly && <ReadOnlyBanner />}

      {tab === "verification" && (
        // Le dossier à gauche, la décision collée à droite tant qu'il est en attente (ADR 0252).
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-6">
            {/* Le support ne lit pas les documents : ni liste des points, ni documents, ni décision. */}
            {!readOnly && (
              <Section id="a-verifier" title={t.checklist.title} tone="highlight">
                {checklistItems.length === 0 ? (
                  <p className="text-success">
                    {pending ? t.checklist.ready : t.checklist.readyValidated}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {checklistItems.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className="mt-2 size-1.5 shrink-0 rounded-full bg-warning"
                        />
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            )}

            {!readOnly && documentsSection}

            <Section title={t.certifications}>
              <ul className="flex flex-col gap-2">
                {view.certifications.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {fr.certificationTypes[c.type]} · {c.numero} ·{" "}
                      {docT.validUntil(day.format(new Date(c.date_fin)))}
                      {c.verified_at && (
                        <span className="ml-2 text-success">✓ {t.certVerified}</span>
                      )}
                      <CertificationRgeHint type={c.type} rows={rgeList} today={today} />
                    </span>
                    {!readOnly && (
                      <form action={verifyCertification}>
                        <input type="hidden" name="certificationId" value={c.id} />
                        <input type="hidden" name="artisanId" value={artisan.id} />
                        <input
                          type="hidden"
                          name="verified"
                          value={c.verified_at ? "false" : "true"}
                        />
                        <button
                          type="submit"
                          className="min-h-touch text-sm font-medium text-primary underline-offset-2 hover:underline"
                        >
                          {c.verified_at ? t.certUnverify : t.certVerify}
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </Section>

            <Section title={t.rge}>
              <div className="flex flex-col gap-3">
                {rgeStatus && (
                  <Alert tone={rgeStatus === "ok" ? "success" : "error"}>
                    {t.rgeStatus[rgeStatus]}
                  </Alert>
                )}
                {rgeList.length === 0 ? (
                  <p className="text-muted-foreground">
                    {artisan.rgeCheckedAt ? t.rgeNone : t.rgeNever}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1 text-sm">
                    {rgeList.map((r) => (
                      <li key={r.id}>
                        <span className="font-medium">{r.domaine}</span>
                        {" · "}
                        <span className="text-muted-foreground">
                          {[r.nom_certificat ?? r.organisme, r.nom_qualification]
                            .filter(Boolean)
                            .join(" · ")}
                          {" · "}
                          {r.date_fin < today
                            ? t.rgeExpired
                            : docT.validUntil(day.format(new Date(r.date_fin)))}
                        </span>
                        {r.url_certificat && (
                          <>
                            {" · "}
                            <a
                              href={r.url_certificat}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium text-primary underline"
                            >
                              {t.rgeCertificate}
                            </a>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  {artisan.rgeCheckedAt && (
                    <span className="text-muted-foreground">
                      {t.rgeCheckedOn(dateTime.format(new Date(artisan.rgeCheckedAt)))}
                    </span>
                  )}
                  {!readOnly && (
                    <form action={adminRefreshRge}>
                      <input type="hidden" name="artisanId" value={artisan.id} />
                      <button
                        type="submit"
                        className="min-h-touch font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {t.rgeRefresh}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </Section>

            <Section title={t.charter}>
              {charter ? (
                <div className="flex flex-col gap-2">
                  <p>
                    {t.charterSigned(
                      day.format(new Date(charter.accepted_at)),
                      charter.version,
                      charter.signer_name,
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t.charterIdentity(charter.company, charter.siret)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t.engagementSigned(charter.engagement_version)}
                  </p>
                  <svg
                    viewBox="0 0 600 150"
                    role="img"
                    aria-label={t.charterSignature}
                    className="h-24 w-full max-w-md rounded-input border border-border bg-input"
                  >
                    <path
                      d={charter.signature_path}
                      fill="none"
                      stroke="#111728"
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              ) : (
                <p className="text-muted-foreground">{t.charterMissing}</p>
              )}
            </Section>

            {!pending && !readOnly && decisionSection}

            <Section title={sc.artisanSection}>
              {view.spotChecks.length === 0 ? (
                <p className="text-muted-foreground">{sc.artisanNone}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {view.spotChecks.map((c) => (
                    <li key={c.id} className="flex flex-col gap-1">
                      <span>
                        <span className="font-medium">
                          {month.format(new Date(`${c.period}T00:00:00Z`))}
                        </span>
                        {" · "}
                        {c.result ? (sc.results[c.result] ?? c.result) : sc.pending}
                        {c.insurer_called ? ` · ${sc.insurerCalled}` : ""}
                      </span>
                      {c.note && <span className="text-sm text-muted-foreground">{c.note}</span>}
                      {c.result === null && !readOnly && (
                        <Link
                          href={`/admin/conformite/controles#controle-${c.id}` as Route}
                          className="self-start text-sm font-medium text-primary underline-offset-2 hover:underline"
                        >
                          {sc.artisanAction} →
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            {/* Historique des décisions : journal réservé aux admins et à la vérification. */}
            {!readOnly && (
              <Section id="historique" title={t.history}>
                {view.reviews.length === 0 ? (
                  <p className="text-muted-foreground">{t.noHistory}</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {view.reviews.map((r) => (
                      <li key={r.id}>
                        <span className="font-medium">{t.decisions[r.decision]}</span> ·{" "}
                        {dateTime.format(new Date(r.created_at))}
                        {reviewerName(r.admin_id) &&
                          ` · ${t.decidedBy(reviewerName(r.admin_id) ?? "")}`}
                        {r.message && (
                          <span className="block text-sm text-muted-foreground">{r.message}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            )}
          </div>
          {pending && !readOnly && (
            <aside className="flex flex-col gap-6 lg:sticky lg:top-56">{decisionSection}</aside>
          )}
        </div>
      )}

      {tab === "entreprise" && <CompanyTab view={view} label={label} />}
      {tab === "activite" && <ActivityTab view={view} name={name} />}
      {tab === "compte" && <AccountTab view={view} />}
    </div>
  );
}
