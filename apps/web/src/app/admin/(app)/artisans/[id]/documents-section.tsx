import { REQUIRED_DOCUMENT_TYPES, type RequiredDocumentType } from "@menao/core";
import { Check, CircleCheck, Hourglass, Minus, X } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { Tag, type FicheTone } from "@/components/admin/fiche";
import { fr } from "@/i18n/fr";
import { DocumentReview } from "./review-forms";

const t = fr.admin.detail;
const docT = fr.pro.onboarding.documents;
const day = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const dateTime = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

export type AdminDocument = {
  id: string;
  type: string;
  storage_path: string;
  mime_type: string;
  /** Pièce d'identité (ADR 0378) : type de pièce, verso, transmission à Stripe. */
  piece: string | null;
  verso_path: string | null;
  verso_mime_type: string | null;
  partage_stripe: boolean;
  status: string;
  created_at: string;
  date_emission: string | null;
  date_fin: string | null;
  numero: string | null;
  assureur: string | null;
  couverture: string | null;
  covered_trades: string[] | null;
  refusal_reason: string | null;
  verified_at: string | null;
  verified_by: string | null;
  /** « registre » : fiche de vérification générée par MENAO à la place du Kbis (ADR 0217). */
  source: string;
};

export type CompanyReference = {
  name: string | null;
  siret: string | null;
  signer: string | null;
  address: string | null;
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const statusLabel = (status: string) =>
  status === "remplace"
    ? t.docReplaced
    : (docT.statuses[status as keyof typeof docT.statuses] ?? status);

/** État d'une pièce : son rond à gauche, son étiquette à droite (ADR 0643). */
const STATES: Record<string, { tone: FicheTone; icon: typeof Check }> = {
  valide: { tone: "ok", icon: Check },
  en_attente: { tone: "soon", icon: Hourglass },
  refuse: { tone: "late", icon: X },
};

/**
 * Documents du dossier dans le back-office (ADR 0120) : chaque document à vérifier côte à côte
 * avec ce que l'artisan a saisi, la fiche de l'entreprise et les points à contrôler ; motifs de
 * refus en liste ; versions précédentes et auteur de chaque décision.
 */
export function DocumentsSection({
  documents,
  urlByPath,
  reviewable,
  artisanId,
  decennaleExempt,
  company,
  declaredTrades,
  tradeLabel,
  reviewerName,
}: {
  documents: AdminDocument[];
  urlByPath: Map<string | null, string | null>;
  reviewable: boolean;
  artisanId: string;
  decennaleExempt: boolean;
  company: CompanyReference;
  declaredTrades: string[];
  tradeLabel: (code: string) => string;
  reviewerName: (userId: string | null) => string | null;
}) {
  return (
    <ul>
      {REQUIRED_DOCUMENT_TYPES.map((type) => {
        const rows = documents
          .filter((d) => d.type === type)
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        const newest = rows[0];
        // En cours : documents à vérifier, document validé en vigueur, dernier dépôt refusé.
        const current = rows.filter(
          (d) =>
            d.status === "en_attente" ||
            d.status === "valide" ||
            (d === newest && d.status === "refuse"),
        );
        const history = rows.filter((d) => !current.includes(d));
        const main = current[0];
        const state = main ? STATES[main.status] : undefined;
        const Icon = state?.icon ?? Minus;
        return (
          <li key={type} aria-label={docT.types[type]} className="fi-doc">
            <span
              aria-hidden="true"
              className="ad-mark"
              data-tone={state ? (state.tone === "ok" ? undefined : state.tone) : "none"}
            >
              <Icon className="size-4.5" />
            </span>
            <div>
              <div className="fi-doc-title">
                <b>{docT.types[type]}</b>
                <Tag tone={state?.tone}>{main ? statusLabel(main.status) : t.docMissing}</Tag>
              </div>
              {type === "decennale" && decennaleExempt && (
                <p className="text-sm font-medium text-warning">{t.decennaleExempt}</p>
              )}
              {current.map((d) =>
                reviewable && d.status === "en_attente" ? (
                  <SideBySide
                    key={d.id}
                    type={type}
                    doc={d}
                    url={urlByPath.get(d.storage_path) ?? null}
                    versoUrl={d.verso_path ? (urlByPath.get(d.verso_path) ?? null) : null}
                    artisanId={artisanId}
                    company={company}
                    coverage={
                      type === "decennale" && d.covered_trades ? (
                        <CoveredTrades
                          covered={d.covered_trades}
                          declared={declaredTrades}
                          labelOf={tradeLabel}
                        />
                      ) : null
                    }
                  />
                ) : (
                  <CompactRow
                    key={d.id}
                    doc={d}
                    named={d !== main}
                    url={urlByPath.get(d.storage_path) ?? null}
                    versoUrl={d.verso_path ? (urlByPath.get(d.verso_path) ?? null) : null}
                    reviewer={reviewerName(d.verified_by)}
                    coverage={
                      type === "decennale" && d.covered_trades ? (
                        <CoveredTrades
                          covered={d.covered_trades}
                          declared={declaredTrades}
                          labelOf={tradeLabel}
                        />
                      ) : null
                    }
                  />
                ),
              )}
              {history.length > 0 && (
                <details className="text-sm">
                  <summary className="min-h-touch cursor-pointer font-medium text-primary-strong">
                    {t.docHistory(history.length)}
                  </summary>
                  <ul className="mt-2 flex flex-col gap-3 border-l-2 border-border pl-3">
                    {history.map((d) => (
                      <li key={d.id}>
                        <CompactRow
                          doc={d}
                          named
                          url={urlByPath.get(d.storage_path) ?? null}
                          versoUrl={d.verso_path ? (urlByPath.get(d.verso_path) ?? null) : null}
                          reviewer={reviewerName(d.verified_by)}
                          coverage={null}
                        />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Valeurs saisies par l'artisan, selon le type de document. */
function enteredValues(type: RequiredDocumentType, d: AdminDocument): [string, string][] {
  const date = (v: string | null) => (v ? day.format(new Date(v)) : null);
  const rows: [string, string | null][] =
    type === "kbis"
      ? [[t.docEmission, date(d.date_emission)]]
      : type === "urssaf"
        ? [
            [t.docEmission, date(d.date_emission)],
            [t.docSecurityCode, d.numero],
            [t.docEnd, date(d.date_fin)],
          ]
        : type === "identite"
          ? [
              [
                t.docPiece,
                d.piece && d.piece in docT.identity.pieces
                  ? docT.identity.pieces[d.piece as keyof typeof docT.identity.pieces]
                  : null,
              ],
              [t.docEnd, date(d.date_fin)],
              // Choix montré pour les pièces déposées depuis F-181 (type de pièce connu).
              [t.docStripe, d.piece ? (d.partage_stripe ? t.docStripeYes : t.docStripeNo) : null],
            ]
          : [
              [t.docInsurer, d.assureur],
              [t.docNumber, d.numero],
              [t.docEnd, date(d.date_fin)],
              [t.docCoverage, d.couverture],
            ];
  return rows.filter((r): r is [string, string] => Boolean(r[1]));
}

function SideBySide({
  type,
  doc,
  url,
  versoUrl,
  artisanId,
  company,
  coverage,
}: {
  type: RequiredDocumentType;
  doc: AdminDocument;
  url: string | null;
  versoUrl: string | null;
  artisanId: string;
  company: CompanyReference;
  coverage: ReactNode;
}) {
  const entered = enteredValues(type, doc);
  const reference: [string, string | null][] = [
    [t.docCompanyName, company.name],
    [t.docCompanySiret, company.siret],
    [t.docCompanySigner, company.signer],
    [t.docCompanyAddress, company.address],
  ];
  return (
    <div className="fi-review">
      {doc.verso_path && doc.verso_mime_type ? (
        // Pièce d'identité recto verso (ADR 0378) : les deux côtés l'un sous l'autre.
        <div className="flex min-w-0 flex-col gap-4">
          <DocumentPreview
            url={url}
            mime={doc.mime_type}
            label={`${docT.types[type]}, ${t.docRecto.toLowerCase()}`}
          />
          <DocumentPreview
            url={versoUrl}
            mime={doc.verso_mime_type}
            label={`${docT.types[type]}, ${t.docVerso.toLowerCase()}`}
          />
        </div>
      ) : (
        <DocumentPreview url={url} mime={doc.mime_type} label={docT.types[type]} />
      )}
      <div className="flex min-w-0 flex-col gap-4">
        <p className="fi-note">{t.docDeposited(dateTime.format(new Date(doc.created_at)))}</p>
        <Facts title={t.docEntered} rows={entered} />
        {coverage}
        <Facts
          title={t.docCompany}
          rows={reference.filter((r): r is [string, string] => Boolean(r[1]))}
        />
        <div className="flex flex-col gap-2">
          <h4 className="font-semibold">{t.docChecks}</h4>
          <ul className="flex flex-col gap-1.5 text-[0.9375rem]">
            {t.checks[type].map((check) => (
              <li key={check} className="flex items-start gap-2">
                <CircleCheck
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                {check}
              </li>
            ))}
          </ul>
        </div>
        <DocumentReview documentId={doc.id} artisanId={artisanId} />
      </div>
    </div>
  );
}

function Facts({ title, rows }: { title: string; rows: [string, string][] }) {
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">{title}</h4>
      <dl className="grid grid-cols-[minmax(5.5rem,2fr)_3fr] gap-x-4 gap-y-1 text-[0.9375rem]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Aperçu du document : photo affichée, PDF intégré (CSP du back-office), sinon lien. */
function DocumentPreview({
  url,
  mime,
  label,
}: {
  url: string | null;
  mime: string;
  label: string;
}) {
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <div className="overflow-hidden rounded-input border border-border bg-background">
        {url && mime.startsWith("image/") ? (
          <Image
            src={url}
            alt={t.docPreview(label)}
            width={900}
            height={1200}
            unoptimized
            className="h-auto max-h-[36rem] w-full object-contain"
          />
        ) : url && mime === "application/pdf" ? (
          <iframe src={url} title={t.docPreview(label)} className="h-[36rem] w-full" />
        ) : (
          <p className="p-4 text-sm text-muted-foreground">{t.docNoPreview}</p>
        )}
      </div>
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="self-start text-sm font-medium text-primary underline"
        >
          {t.docOpen}
        </a>
      )}
    </figure>
  );
}

function CompactRow({
  doc,
  named = false,
  url,
  versoUrl,
  reviewer,
  coverage,
}: {
  doc: AdminDocument;
  /** Écrit son état : la pièce n'est pas celle du titre (autre version, historique). */
  named?: boolean;
  url: string | null;
  versoUrl: string | null;
  reviewer: string | null;
  coverage: ReactNode;
}) {
  const registry = doc.source === "registre";
  const facts = registry
    ? [t.docRegistry(dateTime.format(new Date(doc.created_at)))]
    : [
        doc.date_fin && docT.validUntil(day.format(new Date(doc.date_fin))),
        !doc.date_fin &&
          doc.date_emission &&
          docT.issuedOn(day.format(new Date(doc.date_emission))),
        doc.assureur,
        doc.numero,
        doc.couverture,
      ].filter(Boolean);
  const trail = registry
    ? []
    : [
        t.docDeposited(dateTime.format(new Date(doc.created_at))),
        doc.verified_at && t.docDecidedBy(dateTime.format(new Date(doc.verified_at)), reviewer),
      ].filter(Boolean);
  return (
    <div className="flex flex-col gap-1">
      {(named || facts.length > 0) && (
        <p className="text-label">
          {named && <b className="font-semibold">{statusLabel(doc.status)}</b>}
          {named && facts.length > 0 && " · "}
          {named ? facts.join(" · ") : capital(facts.join(" · "))}
        </p>
      )}
      {trail.length > 0 && <p className="fi-note">{trail.join(" · ")}</p>}
      {coverage}
      {doc.refusal_reason && (
        <p className="text-danger">{docT.refusedBecause(doc.refusal_reason)}</p>
      )}
      {(url || versoUrl) && (
        <p className="flex flex-wrap gap-x-5">
          {url && (
            <a href={url} target="_blank" rel="noreferrer" className="ad-link">
              {registry ? docT.registry.view : docT.view}
            </a>
          )}
          {versoUrl && (
            <a href={versoUrl} target="_blank" rel="noreferrer" className="ad-link">
              {t.docViewVerso}
            </a>
          )}
        </p>
      )}
    </div>
  );
}

/** Décennale : métiers couverts selon l'artisan, et métiers déclarés non couverts (ADR 0116). */
function CoveredTrades({
  covered,
  declared,
  labelOf,
}: {
  covered: string[];
  declared: string[];
  labelOf: (code: string) => string;
}) {
  const uncovered = declared.filter((code) => !covered.includes(code));
  return (
    <>
      {covered.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t.coverage(covered.map(labelOf).join(", "))}
        </p>
      )}
      {uncovered.length > 0 && (
        <p className="text-sm font-medium text-warning">
          {t.uncovered(uncovered.map(labelOf).join(", "))}
        </p>
      )}
    </>
  );
}
