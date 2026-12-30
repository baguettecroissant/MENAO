import type { LetterModel } from "@menao/documents";
import { DocumentLogo } from "@/components/document-logo";
import { PaperSheet } from "@/components/objects/paper-sheet";
import { fr } from "@/i18n/fr";

const t = fr.pro.letters;

/** Le courrier en papier, issu du même modèle que le PDF (F-489). */
export function LetterPaper({ model, logoUrl }: { model: LetterModel; logoUrl: string | null }) {
  const { tradeName, address, legal, contact } = model.issuer;
  return (
    <PaperSheet as="figure">
      <figcaption className="sr-only">{t.paper(model.recipient)}</figcaption>
      <div className="@container p-5 pt-10 text-sm leading-relaxed sm:p-10 3xl:p-14 3xl:text-base">
        <div className="text-xs leading-snug text-muted-foreground 3xl:text-sm">
          <DocumentLogo url={logoUrl} name={model.issuerName} />
          <p className="text-sm font-semibold text-foreground 3xl:text-base">{model.issuerName}</p>
          {[tradeName, ...address, contact, legal.join(" · ")].filter(Boolean).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <div className="mt-7 ml-auto w-full @md:w-[46%]">
          <p className="font-semibold">{model.recipient}</p>
          {model.address.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
          <p className="mt-6">{model.placeLine}</p>
        </div>
        <p className="mt-7 font-semibold">{t.subjectLine(model.subject)}</p>
        <div className="mt-5 flex flex-col gap-3.5">
          {model.paragraphs.map((text, i) => (
            <p key={i} className="break-words whitespace-pre-line">
              {text}
            </p>
          ))}
        </div>
        <div className="mt-9 ml-auto w-full @md:w-[46%]">
          {model.signature.map((line, i) => (
            <p key={line} className={i === 0 ? "font-semibold" : "text-muted-foreground"}>
              {line}
            </p>
          ))}
        </div>
      </div>
    </PaperSheet>
  );
}
