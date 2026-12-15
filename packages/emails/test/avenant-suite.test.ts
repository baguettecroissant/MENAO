import { describe, expect, it } from "vitest";
import { notificationContent, quoted } from "../src/content.ts";
import { smsContent } from "../src/sms.ts";

// Lot 112 F2 (F-296, ADR 0489) : acompte d'un avenant, avoir de trop-perçu, relances.
// Données fictives, sans donnée personnelle.
const ctx = { siteUrl: "https://menao.example/", firstName: "Camille" };
const chantierId = "22222222-2222-4222-8222-222222222222";
const amendmentId = "44444444-4444-4444-8444-444444444444";
const data = {
  chantier_id: chantierId,
  amendment_id: amendmentId,
  titre: "Sol",
  numero: "DEVIS-2026-0041",
  avenant: 2,
  montant_ttc: 25520,
  sens: "plus",
  jours: 0,
};

describe("avenant avec acompte (lot 112 F2)", () => {
  it("proposé : acompte en %, le reste au solde (particulier et client du carnet)", () => {
    const recu = notificationContent(
      "avenant_recu",
      { ...data, artisan: "Xavier", acompte_pourcent: 30 },
      ctx,
    );
    expect(recu.paragraphs[2]).toBe(
      "Les autres lignes du devis signé restent inchangées. Un acompte de 30\u00a0% du montant de l'avenant est demandé à la signature ; le reste s'ajoute au solde, réglé à la réception des travaux.",
    );
    const sent = notificationContent(
      "devis_client",
      { ...data, artisan: "Paul", lien: "b".repeat(64), moment: "avenant", acompte_pourcent: 30 },
      ctx,
    );
    expect(sent.paragraphs[2]).toContain("Un acompte de 30\u00a0% du montant de l'avenant");
  });

  it("sans acompte : texte d'avant inchangé", () => {
    const recu = notificationContent("avenant_recu", { ...data, artisan: "Xavier" }, ctx);
    expect(recu.paragraphs[2]).toBe(
      "Les autres lignes du devis signé restent inchangées. Le montant de l'avenant s'ajoute au solde, réglé à la réception des travaux.",
    );
    const signe = notificationContent(
      "avenant_signe",
      { ...data, client: "Dominique" },
      { ...ctx, firstName: "Xavier" },
    );
    expect(signe.paragraphs.slice(2)).toEqual([
      "Les travaux de l'avenant peuvent commencer. Son montant s'ajoute au solde du chantier.",
    ]);
  });

  it("signé, à l'artisan : acompte demandé en %, sans montant d'acompte", () => {
    const signe = notificationContent(
      "avenant_signe",
      { ...data, client: "Dominique", acompte_pourcent: 30 },
      { ...ctx, firstName: "Xavier" },
    );
    expect(signe.paragraphs[2]).toBe(
      "Les travaux de l'avenant peuvent commencer. Un acompte de 30\u00a0% est demandé à votre client ; le reste s'ajoute au solde du chantier.",
    );
    expect(signe.paragraphs.join(" ")).not.toContain("76,56");
  });

  it("signé, au client du carnet : acompte à régler à l'entreprise", () => {
    const signed = notificationContent(
      "devis_client",
      {
        ...data,
        artisan: "Paul",
        lien: "b".repeat(64),
        moment: "avenant_signe",
        acompte_pourcent: 30,
      },
      ctx,
    );
    expect(signed.paragraphs).toContain(
      "Un acompte de 30\u00a0% du montant de l'avenant est à régler à Paul ; le reste s'ajoute au solde, réglé à la réception des travaux.",
    );
  });
});

describe("avenant en moins avec trop-perçu (lot 112 F2)", () => {
  const moins = {
    ...data,
    montant_ttc: 163_790,
    sens: "moins",
    avoir_numero: "AV-2026-0003",
    avoir_invoice_id: "55555555-5555-4555-8555-555555555555",
  };

  it("à l'artisan : avoir émis, remboursement à faire depuis l'avenant", () => {
    const signe = notificationContent(
      "avenant_signe",
      { ...moins, client: "Dominique" },
      { ...ctx, firstName: "Xavier" },
    );
    expect(signe.paragraphs[1]).toBe(
      `Dominique a signé l'avenant n°\u00a02 au devis n°\u00a0DEVIS-2026-0041 pour ${quoted("Sol")}, pour une moins-value de 1\u202f637,90\u00a0€ TTC.`,
    );
    expect(signe.paragraphs[3]).toBe(
      "Avec cet avenant, votre client a déjà payé plus que le nouveau total : l'avoir AV-2026-0003 a été émis. Remboursez-lui le trop-perçu depuis l'avenant, par carte ou en notant votre remboursement.",
    );
    expect(signe.cta.url).toBe(
      `https://menao.example/pro/chantiers/${chantierId}/avenants/${amendmentId}`,
    );
  });

  it("au client du carnet : avoir et remboursement par l'entreprise", () => {
    const signed = notificationContent(
      "devis_client",
      { ...moins, artisan: "Paul", lien: "b".repeat(64), moment: "avenant_signe" },
      ctx,
    );
    expect(signed.paragraphs).toContain(
      "Avec cet avenant, vous avez déjà payé plus que le nouveau total des travaux : Paul a émis l'avoir AV-2026-0003 et vous remboursera la différence.",
    );
    expect(signed.cta.label).toBe("Voir l'avenant signé");
  });
});

describe("relance de l'acompte d'un avenant (lot 112 F2)", () => {
  const relance = {
    chantier_id: chantierId,
    titre: "Sol",
    artisan: "Entreprise Exemple",
    tranche: "acompte_avenant",
    montant: 7656,
  };

  it("e-mail : l'acompte de l'avenant, au nom de l'entreprise", () => {
    const c = notificationContent("paiement_relance", relance, ctx);
    expect(c.title).toBe("Acompte de l'avenant à régler");
    expect(c.subject).toBe(`Rappel : l'acompte de l'avenant de votre chantier ${quoted("Sol")}`);
    expect(c.cta.label).toBe("Régler l'acompte");
    const numbered = notificationContent("paiement_relance", { ...relance, avenant: 2 }, ctx);
    expect(numbered.subject).toContain("l'acompte de l'avenant n°\u00a02");
  });

  it("SMS : l'acompte de l'avenant", () => {
    expect(smsContent("paiement_relance", relance, "menao.fr")).toContain(
      "l'acompte de l'avenant de 76,56",
    );
  });
});
