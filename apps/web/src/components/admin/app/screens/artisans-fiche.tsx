"use client";

import {
  adminReviewChecklist,
  documentIsValid,
  parisToday,
  requiredDocumentTypes,
} from "@menao/core";
import Link from "next/link";
import { notFound, useSearchParams } from "next/navigation";
import { RowObject } from "@/components/admin/face";
import {
  FicheColumns,
  FicheHead,
  FicheTabs,
  Nothing,
  Section,
  Tag,
  type FicheTab,
  type FicheTone,
} from "@/components/admin/fiche";
import type { ScreenProps } from "@/components/app/screens";
import { useTeamAccess } from "@/components/admin/team-access";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDay, formatDayTime, formatPhone } from "@/lib/format";
import { DocumentsSection } from "@/app/admin/(app)/artisans/[id]/documents-section";
import { DecisionForm } from "@/app/admin/(app)/artisans/[id]/review-forms";
import { adminRefreshRge, verifyCertification } from "@/lib/admin/actions";
import type { AnyRoute } from "@/lib/route";
import { SplitView, useListBeside } from "../split-view";
import { useAdminView } from "../use-admin-view";
import { CertificationRgeHint, dateTime, day, type ArtisanView } from "./artisans-fiche-parts";
import { ActivityTab, AccountTab, CompanyTab, SUBSCRIPTION_TONES } from "./artisans-fiche-tabs";

/**
 * Fiche d'un artisan (ADR 0285, 0286), affichée par le navigateur (navigation sans serveur,
 * ADR 0419) : en-tête, puis quatre onglets selon le rôle, chacun disant où il en est (ADR 0643). `onglet` et `rge` (retour de la
 * relecture de l'annuaire RGE) sont lus dans l'adresse : ils ne changent que l'affichage.
 */

const t = fr.admin.detail;
const ARTISAN_TABS = ["verification", "entreprise", "activite", "compte"] as const;
type ArtisanTab = (typeof ARTISAN_TABS)[number];
const sc = fr.admin.spotChecks;
const month = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const docT = fr.pro.onboarding.documents;
type RgeStatus = keyof typeof t.rgeStatus;

const STATUS_TONES: Partial<Record<ArtisanView["artisan"]["status"], FicheTone>> = {
  valide: "ok",
  en_verification: "soon",
  suspendu: "late",
  refuse: "late",
  radie: "late",
};
const TAB_OBJECTS = {
  verification: "attestation",
  entreprise: "casque",
  activite: "ephemeride",
  compte: "cles",
} as const;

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
  const { artisan, charter, prepared, menaoScore, lead } = view;
  // Selon les droits (ADR 0640) : les documents et la décision à qui traite les dossiers, le compte
  // à qui peut le bloquer ou le retirer des recherches ; le reste de la fiche se lit.
  const { acts, sees } = useTeamAccess();
  const readOnly = !acts("dossiers");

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
  const required = requiredDocumentTypes({ decennaleExempt: artisan.decennaleExempt });
  const checkedDocs = required.filter((type) => {
    const d = docs.find((x) => x.type === type && x.status === "valide");
    return (
      d?.status === "valide" &&
      documentIsValid(type, {
        status: d.status,
        dateEmission: d.date_emission,
        dateFin: d.date_fin,
      })
    );
  }).length;
  const allDocsValid = checkedDocs === required.length;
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
  // L'activité (demandes, abonnement, parrainage) va avec une rubrique qui la suit : un profil limité
  // aux dossiers n'a que la vérification et l'entreprise (ADR 0286).
  const seesActivity = sees("clients", "croissance", "commerciaux", "argent");
  const tabs = ARTISAN_TABS.filter((key) =>
    key === "compte" ? acts("comptes", "retrait") : key !== "activite" || seesActivity,
  );
  const tab: ArtisanTab =
    tabs.find((key) => key === onglet) ??
    (!seesActivity || (!readOnly && (pending || rgeStatus || awaitingReview))
      ? "verification"
      : "activite");
  const base = `/admin/artisans/${artisan.id}`;
  const sub = view.subscription;
  const toCheck = checklist.pendingDocuments + checklist.pendingCertifications;
  const notes: Record<ArtisanTab, string> = {
    verification: pending
      ? t.tabNotes.toDecide
      : awaitingReview
        ? t.tabNotes.toCheck
        : artisan.status === "brouillon"
          ? t.tabNotes.drafting
          : artisan.status === "valide" || artisan.status === "suspendu"
            ? t.tabNotes.checked
            : t.tabNotes.closed,
    entreprise: [
      view.trades[0] && label(view.tradeRef, view.trades[0]),
      artisan.adresseCommune ?? view.zones[0],
    ]
      .filter(Boolean)
      .join(" · "),
    activite:
      lead && lead.progress.target !== null
        ? t.tabNotes.leads(lead.progress.received, lead.progress.target)
        : menaoScore
          ? t.tabNotes.score(Math.round(menaoScore.score))
          : t.tabNotes.noActivity,
    compte: view.account?.banned
      ? t.tabNotes.blocked
      : artisan.status === "suspendu"
        ? t.tabNotes.withdrawn
        : t.tabNotes.open,
  };
  const ficheTabs: FicheTab[] = tabs.map((key) => ({
    key,
    href: `${base}?onglet=${key}`,
    label: t.tabs[key],
    object: TAB_OBJECTS[key],
    note: notes[key],
    count: key === "verification" && !readOnly ? toCheck : undefined,
  }));
  const phone = view.contact?.phone;
  const history = (
    <Section id="historique" title={t.history}>
      {view.reviews.length === 0 ? (
        <Nothing>{t.noHistory}</Nothing>
      ) : (
        <ul className="fi-line">
          {view.reviews.map((r) => (
            <li key={r.id}>
              <b className="font-semibold">{t.decisions[r.decision]}</b>
              <span className="block text-sm text-muted-foreground">
                {dateTime.format(new Date(r.created_at))}
                {reviewerName(r.admin_id) && ` · ${t.decidedBy(reviewerName(r.admin_id) ?? "")}`}
              </span>
              {r.message && <p className="mt-1 text-label">{r.message}</p>}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );

  return (
    <div className="fi">
      <FicheHead
        back={{ href: "/admin/artisans", label: t.back }}
        object="casque"
        photo={view.avatarUrl}
        title={name}
        tags={
          <>
            <Tag tone={STATUS_TONES[artisan.status]}>
              {(artisan.status === "suspendu" &&
                t.suspensionReasons[
                  artisan.suspensionReason as keyof typeof t.suspensionReasons
                ]) ||
                fr.admin.status[artisan.status]}
            </Tag>
            {artisan.software && <Tag tone="blue">{fr.admin.list.software}</Tag>}
            {sub && (
              <Tag tone={SUBSCRIPTION_TONES[sub.status]}>
                {`${sub.planName ?? sub.planCode} · ${t.subscriptionStatus[sub.status] ?? sub.status}`}
              </Tag>
            )}
          </>
        }
        meta={[
          artisan.siret && `SIRET ${artisan.siret}`,
          t.signedUpOn(formatDay(artisan.createdAt)),
          phone && formatPhone(phone),
        ]}
        actions={
          <>
            {phone && (
              <a href={`tel:${phone}`} className="ad-btn">
                {fr.admin.fiche.call}
              </a>
            )}
            {artisan.publicPageUrl && (
              <a href={artisan.publicPageUrl} target="_blank" rel="noreferrer" className="ad-btn">
                {t.publicProfile}
              </a>
            )}
            {pending && !readOnly && (
              <Link
                href={`${base}?onglet=verification#decision` as AnyRoute}
                className="ad-btn"
                data-main=""
              >
                {t.decide}
              </Link>
            )}
          </>
        }
      />
      <FicheTabs label={t.tabs.label} current={tab} tabs={ficheTabs} />
      {prepared && (
        <Section
          title={fr.commercialField.admin.prepared.title(prepared.commercial)}
          object="carte"
          aside={
            <>
              <Tag tone="blue">{fr.commercialField.admin.prepared.code(prepared.code)}</Tag>
              <Link
                href={`/admin/commerciaux/${prepared.commercial_id}` as AnyRoute}
                className="ad-link"
              >
                {t.advisorPage}
              </Link>
            </>
          }
          note={[
            fr.commercialField.admin.prepared.created(formatDayTime(prepared.created_at)),
            prepared.opened_at &&
              fr.commercialField.admin.prepared.opened(formatDayTime(prepared.opened_at)),
            prepared.converted_at &&
              fr.commercialField.admin.prepared.converted(formatDayTime(prepared.converted_at)),
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      )}

      {tab === "verification" && (
        <FicheColumns
          main={
            <>
              {/* Sans le droit de décider, les documents ne se lisent pas. */}
              {!readOnly && (
                <section
                  id="a-verifier"
                  aria-label={t.checklist.title}
                  data-ready={checklistItems.length === 0 || undefined}
                  className="ad-card fi-progress"
                >
                  <RowObject name={checklistItems.length === 0 ? "cocarde" : "sablier"} />
                  <div>
                    <h2>
                      {checklistItems.length > 0
                        ? t.checklist.title
                        : pending
                          ? t.checklist.ready
                          : t.checklist.readyValidated}
                    </h2>
                    <span aria-hidden="true" className="ad-gauge">
                      <i style={{ width: `${(100 * checkedDocs) / required.length}%` }} />
                    </span>
                    <p className="text-label">{t.docsChecked(checkedDocs, required.length)}</p>
                    {checklistItems.length > 0 && (
                      <ul>
                        {checklistItems.map((item) => (
                          <li key={item} className="ad-tag whitespace-normal" data-tone="soon">
                            {item}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              )}
              {!readOnly && (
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
              )}
              <Section title={t.proofs}>
                {view.certifications.length === 0 ? (
                  <Nothing>{t.noCertification}</Nothing>
                ) : (
                  <ul>
                    {view.certifications.map((c) => (
                      <li key={c.id} className="ad-item flex-wrap">
                        <div className="ad-text">
                          <b>{`${fr.certificationTypes[c.type]} · ${c.numero}`}</b>
                          <small>{docT.validUntil(day.format(new Date(c.date_fin)))}</small>
                          <CertificationRgeHint type={c.type} rows={rgeList} today={today} />
                        </div>
                        {c.verified_at && <Tag tone="ok">✓ {t.certVerified}</Tag>}
                        {!readOnly && (
                          <form action={verifyCertification}>
                            <input type="hidden" name="certificationId" value={c.id} />
                            <input type="hidden" name="artisanId" value={artisan.id} />
                            <input
                              type="hidden"
                              name="verified"
                              value={c.verified_at ? "false" : "true"}
                            />
                            <button type="submit" className={c.verified_at ? "ad-link" : "ad-btn"}>
                              {c.verified_at ? t.certUnverify : t.certVerify}
                            </button>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-col gap-2 border-t border-border pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-x-4">
                    <h3>{t.rgeShort}</h3>
                    {!readOnly && (
                      <form action={adminRefreshRge}>
                        <input type="hidden" name="artisanId" value={artisan.id} />
                        <button type="submit" className="ad-link">
                          {t.rgeRefresh}
                        </button>
                      </form>
                    )}
                  </div>
                  {rgeStatus && (
                    <Alert tone={rgeStatus === "ok" ? "success" : "error"}>
                      {t.rgeStatus[rgeStatus]}
                    </Alert>
                  )}
                  {rgeList.length === 0 ? (
                    <Nothing>{artisan.rgeCheckedAt ? t.rgeNone : t.rgeNever}</Nothing>
                  ) : (
                    <ul>
                      {rgeList.map((r) => (
                        <li key={r.id} className="ad-item">
                          <div className="ad-text">
                            <b>{r.domaine}</b>
                            <small>
                              {[r.nom_certificat ?? r.organisme, r.nom_qualification]
                                .filter(Boolean)
                                .join(" · ")}
                              {" · "}
                              {r.date_fin < today
                                ? t.rgeExpired
                                : docT.validUntil(day.format(new Date(r.date_fin)))}
                            </small>
                          </div>
                          {r.url_certificat && (
                            <a
                              href={r.url_certificat}
                              target="_blank"
                              rel="noreferrer"
                              className="ad-link"
                            >
                              {t.rgeCertificate}
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {artisan.rgeCheckedAt && (
                    <p className="fi-note">
                      {t.rgeCheckedOn(dateTime.format(new Date(artisan.rgeCheckedAt)))}
                    </p>
                  )}
                </div>
              </Section>
            </>
          }
          aside={
            <>
              {!readOnly && (
                <Section id="decision" title={t.decision} object={pending ? "plume" : undefined}>
                  {pending ? (
                    <DecisionForm artisanId={artisan.id} canValidate={allDocsValid} />
                  ) : (
                    <Nothing>{t.decisionNotPending}</Nothing>
                  )}
                </Section>
              )}
              <Section title={t.charter} object={charter ? "signature" : undefined}>
                {charter ? (
                  <>
                    <svg
                      viewBox="0 0 600 150"
                      role="img"
                      aria-label={t.charterSignature}
                      className="fi-paper"
                    >
                      <path
                        d={charter.signature_path}
                        fill="none"
                        stroke="#16287a"
                        strokeWidth={3}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <p className="font-medium">
                      {t.charterSigned(
                        day.format(new Date(charter.accepted_at)),
                        charter.version,
                        charter.signer_name,
                      )}
                    </p>
                    <p className="fi-note">
                      {t.charterIdentity(charter.company, charter.siret)}
                      <br />
                      {t.engagementSigned(charter.engagement_version)}
                    </p>
                  </>
                ) : (
                  <Nothing>{t.charterMissing}</Nothing>
                )}
              </Section>
              {history}
              <Section title={sc.artisanSection}>
                {view.spotChecks.length === 0 ? (
                  <Nothing>{sc.artisanNone}</Nothing>
                ) : (
                  <ul className="fi-line">
                    {view.spotChecks.map((c) => (
                      <li key={c.id}>
                        <b className="font-semibold first-letter:uppercase">
                          {month.format(new Date(`${c.period}T00:00:00Z`))}
                        </b>
                        <span className="block text-label">
                          {c.result ? (sc.results[c.result] ?? c.result) : sc.pending}
                          {c.insurer_called ? ` · ${sc.insurerCalled}` : ""}
                        </span>
                        {c.note && (
                          <span className="block text-sm text-muted-foreground">{c.note}</span>
                        )}
                        {c.result === null && !readOnly && (
                          <Link
                            href={`/admin/conformite/controles#controle-${c.id}` as AnyRoute}
                            className="ad-link"
                          >
                            {sc.artisanAction}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </>
          }
        />
      )}

      {tab === "entreprise" && <CompanyTab view={view} label={label} />}
      {tab === "activite" && <ActivityTab view={view} name={name} />}
      {tab === "compte" && <AccountTab view={view} />}
    </div>
  );
}
