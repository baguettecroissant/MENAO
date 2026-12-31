import { describe, expect, it } from "vitest";
import {
  emailPreferences,
  notificationCategory,
  RECAP_HOURS,
  recapPreferences,
  WEB_ONLY_NOTIFICATIONS,
} from "../src/notifications";

describe("préférences de notification (F-41)", () => {
  it("catégories : activité, rappels, sinon transactionnelle", () => {
    expect(notificationCategory("chantier_nouveautes")).toBe("activite");
    expect(notificationCategory("nouveaux_messages")).toBe("activite");
    expect(notificationCategory("recommandation_partenaire")).toBe("activite");
    expect(notificationCategory("rdv_rappel")).toBe("rappels");
    expect(notificationCategory("avis_relance")).toBe("rappels");
    expect(notificationCategory("acompte_relance")).toBe("rappels");
    expect(notificationCategory("planning_relance")).toBe("rappels");
    expect(notificationCategory("inscription_relance")).toBe("rappels");
    expect(notificationCategory("levee_relance")).toBe("rappels");
    expect(notificationCategory("parrainage_suggestion")).toBe("rappels");
    // Ajoutées par l'audit des notifications (ADR 0183).
    expect(notificationCategory("avis_reponse")).toBe("activite");
    expect(notificationCategory("filleul_valide")).toBe("activite");
    expect(notificationCategory("devis_relance")).toBe("rappels");
    expect(notificationCategory("demarrage_rappel")).toBe("rappels");
    for (const type of ["demande_envoyee", "dossier_envoye", "devis_expire"]) {
      expect(notificationCategory(type)).toBe("transactionnel");
    }
    for (const type of ["devis_recu", "acompte_paye", "pv_signe", "litige_ouvert", "avis_recu"]) {
      expect(notificationCategory(type)).toBe("transactionnel");
    }
    // Avenants (ADR 0488) : toujours envoyés, comme le devis.
    for (const type of [
      "avenant_recu",
      "avenant_signe",
      "avenant_refuse",
      "acompte_avenant_paye",
      "virement_annonce",
      "situation_payee",
      // Retenue de garantie (lot 114, ADR 0492).
      "retenue_echeance",
      "retenue_reserve",
      "retenue_reserve_levee",
      // Ticket envoyé par l'équipe (lot 115 C, ADR 0495) : jamais désactivable, sans e-mail.
      "ticket_envoye",
      // Factures reçues par e-mail (ADR 0497) : jamais désactivables.
      "factures_email_recues",
      "factures_email_refusees",
      // Avoir après un remboursement fait dans Stripe (lot 118, ADR 0502).
      "avoir_remboursement",
      // Factures électroniques reçues (lot 119, ADR 0503) : jamais désactivables, sans e-mail.
      "factures_electroniques_recues",
      // Visite à décaler (F-333, ADR 0516) : comme le créneau choisi, toujours envoyée.
      "rdv_a_decaler",
      // « Besoin d'aide ? » (lot 126, ADR 0521) : demandée par l'artisan, toujours envoyée.
      "equipe_aide_demandee",
      "conseiller_aide",
      "aide_visio",
      "aide_injoignable",
      "aide_lien",
      // Virements de Stripe (F-498, ADR 0658) : leur propre réglage, dans « Mon solde ».
      "virement_parti",
      "virement_arrive",
      "virement_refuse",
    ]) {
      expect(notificationCategory(type)).toBe("transactionnel");
    }
  });

  it("préférences lues dans le profil, tout activé par défaut", () => {
    expect(emailPreferences({})).toEqual({ activite: true, rappels: true });
    expect(emailPreferences(null)).toEqual({ activite: true, rappels: true });
    expect(emailPreferences({ email: { activite: false } })).toEqual({
      activite: false,
      rappels: true,
    });
    expect(emailPreferences({ email: { activite: "non", rappels: false } })).toEqual({
      activite: true,
      rappels: false,
    });
  });
});

describe("notifications réservées au web (règle 10)", () => {
  it("abonnement, mois offert, relance d'activation et rappels d'engagement : jamais dans l'application ni en push", () => {
    expect(WEB_ONLY_NOTIFICATIONS).toEqual([
      "abonnement_impaye",
      "mois_offert",
      "activation_relance",
      "essai_fin_proche",
      "abonnement_reconduction",
      "abonnement_arret",
    ]);
  });
});

describe("récapitulatifs de l'artisan (F-234)", () => {
  it("activés par défaut à 18 h ; valeurs inattendues ignorées ; rien pour un compte non concerné", () => {
    expect(recapPreferences(null)).toBeNull();
    expect(recapPreferences({})).toEqual({ soir: true, semaine: true, heure: 18 });
    expect(recapPreferences({ soir: false, semaine: "non", heure: 20 })).toEqual({
      soir: false,
      semaine: true,
      heure: 20,
    });
    expect(recapPreferences({ heure: 9 })?.heure).toBe(18);
    expect(RECAP_HOURS).toEqual([17, 18, 19, 20, 21]);
  });

  it("des rappels : l'e-mail se coupe avec les autres rappels", () => {
    expect(notificationCategory("recap_demain")).toBe("rappels");
    expect(notificationCategory("recap_semaine")).toBe("rappels");
  });
});
