import {
  companyCompliance,
  isDocumentInOrder,
  MONITORED_DOCUMENT_TYPES,
  nextDocumentExpiry,
  type CompanyDocumentLine,
} from "@menao/core";
import { Check, Clock, X, type LucideIcon } from "lucide-react";
import { DocumentUpload } from "@/app/pro/onboarding/documents/document-upload";
import { RealObject } from "@/components/objects/objects";
import { DocumentHelpDisclosure } from "@/components/pro/document-help";
import { Fold, FoldGroup, FoldLine } from "@/components/pro/fold";
import { Alert, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { setDecennaleExempt } from "@/lib/artisan/actions";
import { getOnboardingContext, type OnboardingContext } from "@/lib/artisan/context";
import { formatDay } from "@/lib/format";

const t = fr.pro.company;
const p = t.papers;
const d = fr.pro.onboarding.documents;
const home = fr.proLive.home;
const names: Partial<Record<string, string>> = p.names;

type Paper = OnboardingContext["documents"][number];

const MARK: Record<CompanyDocumentLine["state"], { icon: LucideIcon; className: string }> = {
  ok: { icon: Check, className: "bg-success-soft text-success" },
  registry: { icon: Check, className: "bg-success-soft text-success" },
  inReview: { icon: Clock, className: "bg-primary-soft text-primary-strong" },
  renew: { icon: Clock, className: "bg-warning-soft text-warning" },
  missing: { icon: Clock, className: "bg-warning-soft text-warning" },
  expired: { icon: X, className: "bg-danger-soft text-danger" },
  refused: { icon: X, className: "bg-danger-soft text-danger" },
};

/**
 * « Mes papiers » d'un artisan validé (F-14, F-51 ; F-454, ADR 0616) : tout est à jour ou non,
 * puis une ligne par pièce, la première à renouveler en haut. Une pièce surveillée se remplace
 * sur place ; celle qui attend un geste (ou celle de l'adresse, `?type=`) est déjà ouverte.
 */
export async function CompanyPapers({ type: asked }: { type?: string }) {
  const { supabase, userId, artisan, documents, snapshot, tradeCodes } =
    await getOnboardingContext();
  const paths = documents.flatMap((doc) =>
    doc.verso_path ? [doc.storage_path, doc.verso_path] : [doc.storage_path],
  );
  const [{ data: trades }, { data: signed }] = await Promise.all([
    // Métiers déclarés, proposés avec la décennale (ADR 0116).
    supabase
      .from("trades")
      .select("code, label")
      .in("code", tradeCodes.length ? tradeCodes : ["-"])
      .order("sort_order"),
    // URL signées de courte durée (5 min) : les documents restent privés (spec F-43).
    paths.length
      ? supabase.storage.from("artisan-documents").createSignedUrls(paths, 300)
      : Promise.resolve({ data: [] }),
  ]);
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const compliance = companyCompliance(documents, {
    decennaleExempt: snapshot.decennaleExempt,
    registryVerified: snapshot.siretVerified && snapshot.sireneActive,
  });
  // Logiciel seul (F-515) : ses devis portent la décennale, aucune autre pièce n'est demandée.
  const software = artisan.logiciel;
  const { renewal } = compliance;
  const lines = software
    ? compliance.lines.filter((line) => line.type === "decennale")
    : compliance.lines;
  // Renouvellement par l'artisan validé ou suspendu (F-51), pour les pièces surveillées.
  const active = artisan.status === "valide" || artisan.status === "suspendu";
  const canReplace = (line: CompanyDocumentLine) =>
    active && (MONITORED_DOCUMENT_TYPES as readonly string[]).includes(line.type);
  const rows = [...lines].sort(
    (a, b) =>
      Number(isDocumentInOrder(a)) - Number(isDocumentInOrder(b)) ||
      (a.dateFin ?? "9999").localeCompare(b.dateFin ?? "9999"),
  );
  const opened =
    rows.find((line) => line.type === asked && canReplace(line)) ??
    rows.find((line) => !isDocumentInOrder(line) && line.state !== "inReview" && canReplace(line));

  return (
    <div className="@container flex flex-col gap-6">
      {software ? (
        <SoftwareInsurance
          exempt={snapshot.decennaleExempt}
          given={documents.some((doc) => doc.type === "decennale" && doc.status !== "refuse")}
        />
      ) : (
        <Summary lines={lines} renewal={renewal} />
      )}
      <FoldGroup>
        {rows.map((line) => {
          const papers = documents
            .filter((doc) => doc.type === line.type && (doc.status as string) !== "remplace")
            .sort((a, b) => Number(b.status === "valide") - Number(a.status === "valide"));
          const current = papers[0];
          // Remplacement déposé : ce qu'il devient se lit sans ouvrir la ligne. Refusé, il passe
          // avant l'échéance de la pièce, qui reste écrite à côté.
          const replacing =
            line.state === "ok" || line.replacement === "refuse" ? line.replacement : null;
          const mark = MARK[replacing === "refuse" ? "refused" : line.state];
          const Icon = mark.icon;
          const until = line.dateFin
            ? t.compliance.until(formatDay(line.dateFin))
            : line.type === "kbis"
              ? p.noEnd
              : null;
          const shared = {
            visual: (
              <span
                aria-hidden="true"
                className={`grid size-10 shrink-0 place-items-center rounded-full ${mark.className}`}
              >
                <Icon className="size-5" />
              </span>
            ),
            title: names[line.type] ?? line.type,
            detail: replacing ? (
              <span
                className={`font-medium ${replacing === "refuse" ? "text-danger" : "text-primary-strong"}`}
              >
                {line.state === "ok"
                  ? p.replacement[replacing]
                  : `${t.compliance.expiresIn(line.daysLeft ?? -1)} · ${p.replacement[replacing].toLowerCase()}`}
              </span>
            ) : (
              <>
                <span className={until && isDocumentInOrder(line) ? "@max-3xl:hidden" : ""}>
                  <Detail line={line} current={current} />
                </span>
                {until && isDocumentInOrder(line) && <span className="@3xl:hidden">{until}</span>}
              </>
            ),
          };
          const date = (
            <span className="hidden w-52 shrink-0 text-sm text-muted-foreground @3xl:block">
              {isDocumentInOrder(line) && until}
            </span>
          );
          if (!canReplace(line)) {
            return (
              <FoldLine
                key={line.type}
                {...shared}
                trailing={
                  <>
                    {date}
                    {current && <View doc={current} urls={urls} />}
                  </>
                }
              >
                {current?.status === "refuse" && current.refusal_reason && (
                  <div className="px-4 pb-4 sm:px-5">
                    <Alert tone="error">{d.refusedBecause(current.refusal_reason)}</Alert>
                  </div>
                )}
              </FoldLine>
            );
          }
          return (
            <Fold
              key={line.type}
              id={`doc-${line.type}`}
              open={line === opened}
              action={current ? p.replace : p.add}
              {...shared}
              trailing={date}
            >
              {papers.map((doc) => (
                <PaperFacts key={doc.id} doc={doc} renewing={doc !== current} urls={urls} />
              ))}
              <DocumentHelpDisclosure type={line.type} />
              <DocumentUpload
                type={line.type}
                userId={userId}
                trades={line.type === "decennale" ? (trades ?? []) : undefined}
                label={d.renew}
              />
              {line.type === asked && (
                <div className="flex flex-col gap-2 text-sm text-label">
                  <p className="font-semibold text-foreground">{d.checksTitle}</p>
                  <ul className="flex flex-col gap-2">
                    {d.checks[line.type].map((check) => (
                      <li key={check} className="flex gap-2.5">
                        <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                        {check}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Fold>
          );
        })}
        {snapshot.decennaleExempt && (
          <FoldLine
            icon={Check}
            title={p.names.decennale}
            detail={fr.pro.onboarding.dossier.states.exempt}
          />
        )}
      </FoldGroup>
      <p className="text-sm text-muted-foreground">{p.privacy}</p>
    </div>
  );
}

/** Logiciel seul : pourquoi la décennale, et la dispense pour un métier qui n'y est pas soumis. */
function SoftwareInsurance({ exempt, given }: { exempt: boolean; given: boolean }) {
  const s = fr.pro.software.papers;
  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg sm:text-xl">{s.title}</h2>
        <p className="max-w-2xl text-[0.9375rem] text-label">{s.text}</p>
      </div>
      {(exempt || !given) && (
        <form action={setDecennaleExempt}>
          <input type="hidden" name="value" value={exempt ? "non" : "oui"} />
          <button type="submit" className={buttonClasses({ variant: "outline", size: "sm" })}>
            {exempt ? d.exemptCancel : d.exemptDeclare}
          </button>
        </form>
      )}
    </div>
  );
}

/** L'essentiel : tout est à jour et la prochaine échéance, ou ce qu'il faut déposer. */
function Summary({
  lines,
  renewal,
}: Pick<ReturnType<typeof companyCompliance>, "lines" | "renewal">) {
  const waiting = lines.filter((line) => !isDocumentInOrder(line));
  const next = nextDocumentExpiry(lines);
  const toSend = waiting.filter((line) => line.state !== "inReview").length;
  const [title, text, tone] =
    waiting.length === 0
      ? [
          p.allGood,
          next
            ? p.nextLong(
                (home.documentNames as Record<string, string>)[next.type] ?? next.type,
                formatDay(next.dateFin),
              )
            : p.noExpiry,
          "border-success/20 bg-success-soft",
        ]
      : renewal
        ? [
            home.documentAlert(home.documentNames[renewal.type] ?? renewal.type, renewal.daysLeft),
            home.documentAlertText(formatDay(renewal.dateFin), renewal.daysLeft < 0),
            "border-warning/25 bg-warning-soft",
          ]
        : toSend > 0
          ? [p.toSend(toSend), p.toSendText, "border-warning/25 bg-warning-soft"]
          : [p.inReview, p.inReviewText, "border-primary/20 bg-primary-softer"];
  return (
    <section
      aria-labelledby="papiers-resume"
      className={`flex items-center gap-4 rounded-card border p-4 shadow-card @3xl:gap-6 @3xl:px-8 @3xl:py-6 ${tone}`}
    >
      <RealObject name="attestation" className="size-14 shrink-0 @3xl:size-16" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 id="papiers-resume" className="text-[1.3125rem] leading-tight">
          {title}
        </h2>
        <p className="text-[0.9375rem] text-pretty">{text}</p>
      </div>
    </section>
  );
}

/** Sous le nom d'une pièce : ce qui la décrit, ou ce qu'elle attend. */
function Detail({ line, current }: { line: CompanyDocumentLine; current: Paper | undefined }) {
  const c = t.compliance;
  switch (line.state) {
    case "renew":
    case "expired":
      return (
        <span
          className={`font-medium ${line.state === "expired" ? "text-danger" : "text-warning"}`}
        >
          {c.expiresIn(line.daysLeft ?? -1)}
        </span>
      );
    case "inReview":
      return c.inReview;
    case "refused":
      return <span className="font-medium text-danger">{c.refused}</span>;
    case "missing":
      return <span className="font-medium text-warning">{c.missing}</span>;
    default:
      if (line.type === "kbis") {
        return current?.date_emission
          ? capitalized(d.issuedOn(formatDay(current.date_emission)))
          : p.registry;
      }
      return current?.couverture || p.checked;
  }
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Une pièce déposée : son assureur, son numéro, ses dates, le document lui-même. */
function PaperFacts({
  doc,
  renewing,
  urls,
}: {
  doc: Paper;
  renewing: boolean;
  urls: ReadonlyMap<string | null, string | null>;
}) {
  const facts = [
    renewing && d.renewal,
    d.statuses[doc.status],
    doc.assureur,
    doc.numero,
    doc.date_emission && d.issuedOn(formatDay(doc.date_emission)),
    doc.date_fin && d.validUntil(formatDay(doc.date_fin)),
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 flex-[1_1_14rem] text-sm text-label">{facts.join(" · ")}</p>
        <View doc={doc} urls={urls} />
      </div>
      {doc.status === "refuse" && doc.refusal_reason && (
        <Alert tone="error">{d.refusedBecause(doc.refusal_reason)}</Alert>
      )}
    </div>
  );
}

/** Le document, et le verso d'une pièce d'identité (ADR 0378). */
function View({ doc, urls }: { doc: Paper; urls: ReadonlyMap<string | null, string | null> }) {
  const sides = [
    { url: urls.get(doc.storage_path), text: p.view, label: d.view },
    {
      url: doc.verso_path ? urls.get(doc.verso_path) : undefined,
      text: p.viewVerso,
      label: d.identity.viewVerso,
    },
  ];
  return (
    <span className="flex shrink-0 gap-2">
      {sides.map(
        ({ url, text, label }) =>
          url && (
            <a
              key={text}
              href={url}
              target="_blank"
              rel="noreferrer"
              aria-label={label}
              className={buttonClasses({ variant: "secondary", size: "sm", block: false })}
            >
              {text}
            </a>
          ),
      )}
    </span>
  );
}
