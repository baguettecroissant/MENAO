/**
 * Courrier de l'entreprise (F-489, ADR 0650) : réponse de `letter_document` → contenu mis en forme,
 * le même à l'écran et dans le PDF. Partagé par generate-pdf, le site et l'application.
 */
import { dateLong, winAnsi, winAnsiLines } from "./format.ts";
import { issuerData, type QuoteDocument } from "./quote-data.ts";
import { cityName } from "../../core/src/french.ts";
import { documentStyle, type DocumentStyle } from "../../core/src/document-style.ts";
import { issuerParts, type IssuerParts } from "./quote-model.ts";

export type LetterDocument = {
  letter: {
    id: string;
    recipient: string;
    address: string[];
    subject: string;
    body: string;
    /** AAAA-MM-JJ. */
    dated: string;
  };
  issuer: QuoteDocument["issuer"];
  /** Prénom et nom du patron. */
  signataire: string | null;
};

export type LetterModel = {
  issuerName: string;
  issuer: IssuerParts;
  style: DocumentStyle;
  recipient: string;
  address: string[];
  placeLine: string;
  subject: string;
  /** Un paragraphe par entrée ; ses retours à la ligne sont gardés. */
  paragraphs: string[];
  signature: string[];
  footer: string;
};

export function letterModel({ letter, issuer, signataire }: LetterDocument): LetterModel {
  const data = issuerData(issuer, letter.dated);
  const name = data.name || (issuer.nom_commercial ?? "");
  const place = issuer.commune?.trim();
  const signed = [signataire, issuer.nom_commercial?.trim() || name].filter(
    (line, i, all): line is string => Boolean(line) && all.indexOf(line) === i,
  );
  return {
    issuerName: winAnsi(name),
    issuer: issuerParts(data),
    style: documentStyle(issuer.doc_style),
    recipient: winAnsi(letter.recipient),
    address: letter.address.map(winAnsi).filter(Boolean),
    placeLine: winAnsi(
      place ? `${cityName(place)}, le ${dateLong(letter.dated)}` : `Le ${dateLong(letter.dated)}`,
    ),
    subject: winAnsi(letter.subject),
    paragraphs: winAnsiLines(letter.body)
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean),
    signature: signed.map(winAnsi),
    footer: winAnsi([name, data.siret && `SIRET ${data.siret}`].filter(Boolean).join(" · ")),
  };
}

/** « Courrier-Assurance-Exemple-2026-12-31.pdf » : retrouvé d'un coup d'œil dans ses fichiers. */
export const letterPdfFilename = ({ letter }: LetterDocument): string =>
  `Courrier-${
    letter.recipient
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "client"
  }-${letter.dated}.pdf`;
