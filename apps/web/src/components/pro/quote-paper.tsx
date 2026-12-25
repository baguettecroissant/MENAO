import { QUOTE_TEXTS, type QuoteDocumentModel } from "@menao/documents";
import { DocumentLogo } from "@/components/document-logo";
import { PaperSheet } from "@/components/objects/paper-sheet";

const t = QUOTE_TEXTS;

/** Pastille qui relie un réglage à sa place sur le devis (F-236, maquette du lot 95). */
function Marker({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="ml-1 inline-flex size-4 items-center justify-center rounded-full bg-primary align-middle text-[0.625rem] font-bold text-white not-italic"
    >
      {n}
    </span>
  );
}

/**
 * Le devis en HTML, issu du même modèle que le PDF. Miniature (maquette « Aperçu du devis ») :
 * coupée en bas, le document complet s'ouvre avec « Voir le PDF ». Sinon, en entier.
 */
export function QuotePaper({
  model,
  label,
  clipped = true,
  logoUrl = null,
  markers = false,
  stamp = null,
}: {
  model: QuoteDocumentModel;
  label: string;
  clipped?: boolean;
  /** Logo de l'entreprise (URL signée), s'il y en a un. */
  logoUrl?: string | null;
  /** Pastilles 1 à 4 : TVA, validité, échéancier, note (« Mes réglages de devis »). */
  markers?: boolean;
  /** Tampon posé sur la feuille entière (« Signé », F-353). */
  stamp?: string | null;
}) {
  const last = model.totals.length - 1;
  const mark = (n: number) => (markers ? <Marker n={n} /> : null);
  const sheet = (
    <>
      <figcaption className="sr-only">{label}</figcaption>
      <div
        className={`@container flex flex-col gap-3 p-5 leading-snug ${clipped ? "max-h-[38rem] overflow-hidden text-[0.6875rem]" : "text-xs sm:p-9 sm:text-[0.8125rem] 3xl:p-14 3xl:text-base"}`}
      >
        {/* Étroit : titre et références au-dessus de l'artisan ; sinon côte à côte, comme le PDF. */}
        <div className="flex flex-col gap-2 @sm:flex-row @sm:items-start @sm:justify-between @sm:gap-4">
          <div className="min-w-0">
            <DocumentLogo url={logoUrl} name={model.issuerName} />
            <p className="text-[0.8125rem] font-semibold">{model.issuerName}</p>
            {model.issuerLines.map((line, i) => (
              <p key={i} className="text-muted-foreground">
                {line}
              </p>
            ))}
          </div>
          <div className="order-first @sm:order-none @sm:shrink-0 @sm:text-right">
            <p className="text-lg font-semibold text-primary">{model.title}</p>
            <p>{model.numberLine}</p>
            <p>{model.dateLine}</p>
            <p className="text-muted-foreground">
              {model.validityLine}
              {mark(2)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-chip bg-primary-softer p-3">
          <div>
            <p className="font-medium text-muted-foreground">{t.client}</p>
            {model.clientLines.map((line, i) => (
              <p key={i} className={i === 0 ? "font-medium" : undefined}>
                {line}
              </p>
            ))}
          </div>
          <div>
            <p className="font-medium text-muted-foreground">{t.site}</p>
            {model.siteLines.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        </div>

        <div>
          <p className="font-semibold">{model.subjectLine}</p>
          <p className="text-muted-foreground">{model.insuranceLine}</p>
          <p className="text-muted-foreground">{model.datesLine}</p>
        </div>

        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-primary-softer text-left text-muted-foreground">
              <th scope="col" className="px-2 py-1 font-medium">
                {t.columns.designation}
              </th>
              <th scope="col" className="px-2 py-1 text-right font-medium">
                {t.columns.total}
              </th>
            </tr>
          </thead>
          <tbody>
            {model.rows.map((row, i) =>
              // Lot 111 : titre de partie, sous-total de partie, ligne en option.
              row.kind === "section" ? (
                <tr key={i} className="border-b border-border">
                  <th scope="rowgroup" colSpan={2} className="px-2 pt-2.5 pb-1 text-left font-bold">
                    {row.designation}
                  </th>
                </tr>
              ) : row.kind === "subtotal" ? (
                <tr key={i} className="border-b border-border font-semibold text-label">
                  <td className="px-2 py-1">{row.designation}</td>
                  <td className="px-2 py-1 text-right whitespace-nowrap">{row.total}</td>
                </tr>
              ) : (
                <tr
                  key={i}
                  className={`border-b border-border align-top ${
                    row.kind === "option" ? "text-muted-foreground" : ""
                  }`}
                >
                  <td className="px-2 py-1.5">
                    <p className="font-medium">{row.designation}</p>
                    {row.description && (
                      <p className="whitespace-pre-line text-muted-foreground">{row.description}</p>
                    )}
                    <p className="text-muted-foreground">
                      {row.quantity} {row.unit} × {row.unitPrice}
                      {!model.vatExempt && ` · ${t.columns.vat} ${row.vat}`}
                    </p>
                  </td>
                  <td className="px-2 py-1.5 text-right whitespace-nowrap">{row.total}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>

        <dl className="ml-auto flex w-3/5 flex-col gap-0.5">
          {model.totals.map(([name, value], i) => (
            <div
              key={name}
              className={`flex justify-between gap-3 px-2 ${
                i === last ? "rounded-chip bg-primary-softer py-1 font-semibold" : ""
              }`}
            >
              <dt>
                {name}
                {i === 1 && !model.vatExempt && mark(1)}
              </dt>
              <dd className="whitespace-nowrap">{value}</dd>
            </div>
          ))}
        </dl>

        <div>
          <p className="font-semibold">
            {t.scheduleTitle}
            {mark(3)}
          </p>
          {model.scheduleLines.map((line, i) => (
            <p key={i}>• {line}</p>
          ))}
          {model.scheduleNote && <p>{model.scheduleNote}</p>}
        </div>
        {model.quoteNote && <p>{model.quoteNote}</p>}
        {model.note && (
          <p>
            {model.note}
            {mark(4)}
          </p>
        )}
        <div className="text-muted-foreground">
          {model.mentions.map((mention, i) => (
            <p key={i}>{mention}</p>
          ))}
        </div>
      </div>
    </>
  );
  if (!clipped) {
    return (
      <PaperSheet as="figure" stamp={stamp}>
        {sheet}
      </PaperSheet>
    );
  }
  return (
    <figure className="relative w-full max-w-md overflow-hidden rounded-chip border border-border bg-surface shadow-card">
      {sheet}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-surface to-transparent"
      />
    </figure>
  );
}
