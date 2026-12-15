/**
 * Information sur le droit de rétractation et formulaire type (C. conso. L221-5, R221-1 et son
 * annexe), pour un devis signé hors établissement : sur place, sur le téléphone de l'artisan
 * (lot 111 D, ADR 0484). Affiché au client avant qu'il signe, puis joint au PDF signé.
 * Avenant signé sur place (lot 112 F1, ADR 0488) : même information, l'avenant cité à la place du
 * devis.
 * TODO(legal) : textes, délai et cas des travaux commencés pendant le délai à faire valider par
 * l'avocate ; pour un avenant, existence et point de départ du délai à confirmer.
 */
import type { QuoteDocument } from "./quote-data.ts";

export type WithdrawalData = {
  /** Entreprise, telle qu'elle figure sur le devis. */
  issuer: { name: string; addressLines: readonly string[]; email: string | null };
  quoteNumero: string | null;
  /** Avenant au devis (lot 112 F1) : l'annexe porte sur l'avenant. */
  amendmentNumber?: number | null;
};

export type WithdrawalModel = {
  title: string;
  info: string[];
  formTitle: string;
  formIntro: string;
  formLines: string[];
  /** Pied des pages de l'annexe. */
  footer: string;
};

export function withdrawalModel(d: WithdrawalData): WithdrawalModel {
  const contact = [d.issuer.name, ...d.issuer.addressLines, d.issuer.email]
    .filter(Boolean)
    .join(", ");
  const amendment = d.amendmentNumber ? `avenant n° ${d.amendmentNumber}` : null;
  // « (devis n° X) », ou « (avenant n° 1 au devis n° X) » pour un avenant.
  const reference = amendment
    ? ` (${amendment}${d.quoteNumero ? ` au devis n° ${d.quoteNumero}` : ""})`
    : d.quoteNumero
      ? ` (devis n° ${d.quoteNumero})`
      : "";
  return {
    title: "Information sur le droit de rétractation",
    info: [
      `Vous avez le droit de vous rétracter du présent contrat${reference}, sans donner de motif, dans un délai de quatorze jours. Le délai de rétractation expire quatorze jours après le jour de la conclusion du contrat, c'est-à-dire de la signature ${amendment ? "de l'avenant" : "du devis"}.`,
      `Pour exercer le droit de rétractation, vous devez notifier à ${contact} votre décision de rétractation au moyen d'une déclaration dénuée d'ambiguïté (par exemple, une lettre envoyée par la poste ou un courrier électronique). Vous pouvez utiliser le modèle de formulaire ci-dessous, mais ce n'est pas obligatoire.`,
      "Pour que le délai de rétractation soit respecté, il suffit que vous transmettiez votre communication relative à l'exercice du droit de rétractation avant l'expiration du délai.",
      "En cas de rétractation de votre part, l'entreprise vous rembourse tous les paiements reçus de vous sans retard excessif et, en tout état de cause, au plus tard quatorze jours à compter du jour où elle est informée de votre décision, en utilisant le même moyen de paiement que celui que vous avez utilisé, sauf accord exprès de votre part pour un autre moyen, sans frais pour vous.",
      "Si vous avez demandé que les travaux commencent pendant le délai de rétractation, vous devrez payer un montant proportionnel à ce qui a été réalisé jusqu'au moment où vous avez informé l'entreprise de votre décision de vous rétracter, par rapport à l'ensemble des travaux prévus au contrat.",
    ],
    formTitle: "Formulaire de rétractation",
    formIntro:
      "Veuillez compléter et renvoyer le présent formulaire uniquement si vous souhaitez vous rétracter du contrat.",
    formLines: [
      `À l'attention de : ${contact}`,
      `Je/Nous (*) vous notifie/notifions (*) par la présente ma/notre (*) rétractation du contrat portant sur la prestation de services ci-dessous${reference} :`,
      "Commandé le : ....................................................",
      "Nom du (des) consommateur(s) : ....................................................",
      "Adresse du (des) consommateur(s) : ....................................................",
      "Signature du (des) consommateur(s) (uniquement en cas de notification du présent formulaire sur papier) :",
      "Date : ....................................................",
      "(*) Rayez la mention inutile.",
    ],
    footer: amendment
      ? `Annexe à l'${amendment}${d.quoteNumero ? ` au devis n° ${d.quoteNumero}` : ""} · Information et formulaire de rétractation`
      : d.quoteNumero
        ? `Annexe au devis n° ${d.quoteNumero} · Information et formulaire de rétractation`
        : "Annexe au devis · Information et formulaire de rétractation",
  };
}

/** Entreprise et numéro tirés du devis envoyé (données figées). */
export function withdrawalDataFromQuote(doc: QuoteDocument): WithdrawalData {
  const i = doc.issuer;
  return {
    issuer: {
      name: i.nom_commercial || i.raison_sociale || "",
      addressLines: [i.adresse_ligne, [i.code_postal, i.commune].filter(Boolean).join(" ")].filter(
        (l): l is string => Boolean(l),
      ),
      email: i.email,
    },
    quoteNumero: doc.quote.numero,
  };
}
