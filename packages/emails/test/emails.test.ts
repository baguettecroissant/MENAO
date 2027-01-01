import { Constants } from "@menao/db";
import { describe, expect, it } from "vitest";
import {
  EMAIL_FOOTER,
  NOTIFICATION_TYPES,
  RECRUITMENT_EMAIL_FOOTER,
  messagePushContent,
  notificationContent,
  plainText,
  quoted,
} from "../src/content.ts";
import { renderNotification } from "../src/render.tsx";

const ctx = { siteUrl: "https://menao.example/", firstName: "Camille" };
const ids = {
  request_id: "11111111-1111-4111-8111-111111111111",
  chantier_id: "22222222-2222-4222-8222-222222222222",
};

describe("contenu des notifications (F-41)", () => {
  it("nouvelle demande : client, ville, urgence, échéance et lien vers la demande", () => {
    const c = notificationContent(
      "nouvelle_demande",
      {
        ...ids,
        titre: "Réparer une fuite",
        client: "Dominique",
        ville: "Nice",
        urgence: true,
        expire_le: "2026-10-12T08:00:00Z",
      },
      { ...ctx, firstName: "Noé" },
    );
    expect(c.subject).toBe("Nouvelle demande de chantier à Nice");
    expect(c.paragraphs).toEqual([
      "Bonjour Noé,",
      "Dominique vous a choisi pour son projet «\u00a0Réparer une fuite\u00a0» à Nice.",
      "Le client indique que les travaux sont urgents.",
      "Répondez avant le lundi 12 octobre à 10h00 : fixez un rendez-vous ou refusez la demande.",
    ]);
    expect(c.cta).toEqual({
      label: "Voir la demande",
      url: "https://menao.example/pro/demandes/11111111-1111-4111-8111-111111111111",
    });
  });

  it("rendez-vous fixé, déplacé : date et heure de Paris", () => {
    const fixe = notificationContent(
      "rdv_fixe",
      { ...ids, titre: "Prises", artisan: "Xavier", rendez_vous: "2026-02-20T15:30:00Z" },
      ctx,
    );
    expect(fixe.subject).toBe("Rendez-vous fixé le vendredi 20 février à 16h30");
    expect(fixe.paragraphs[1]).toBe(
      "Xavier a fixé un rendez-vous pour votre projet «\u00a0Prises\u00a0» : le vendredi 20 février à 16h30.",
    );
    expect(fixe.cta).toEqual({
      label: "Voir mon chantier",
      url: `https://menao.example/mon-espace/chantiers/${ids.chantier_id}`,
    });
    const modifie = notificationContent(
      "rdv_modifie",
      { titre: "Prises", artisan: "Xavier", rendez_vous: "2026-07-14T07:00:00Z" },
      ctx,
    );
    expect(modifie.subject).toBe("Rendez-vous déplacé au mardi 14 juillet à 09h00");
    const annule = notificationContent(
      "rdv_annule",
      { titre: "Prises", artisan: "Xavier", rendez_vous: "2026-07-14T07:00:00Z" },
      ctx,
    );
    expect(annule.subject).toBe("Rendez-vous du mardi 14 juillet annulé");
    expect(annule.paragraphs[1]).toBe(
      "Xavier a annulé le rendez-vous du mardi 14 juillet à 09h00 pour votre projet « Prises ».",
    );
  });

  it("rappel de la veille : version client et version artisan (adresse, lien du chantier)", () => {
    const data = {
      ...ids,
      titre: "Prises",
      artisan: "Xavier",
      client: "Camille Exemple",
      adresse: "1 Rue de l'Exemple 06000 Nice",
      rendez_vous: "2026-02-20T15:30:00Z",
    };
    const client = notificationContent("rdv_rappel", { ...data, destinataire: "particulier" }, ctx);
    expect(client.subject).toBe("Rappel : rendez-vous demain à 16h30");
    expect(client.paragraphs[1]).toBe(
      "Xavier vient demain, vendredi 20 février à 16h30 pour votre projet «\u00a0Prises\u00a0».",
    );
    const artisan = notificationContent("rdv_rappel", { ...data, destinataire: "artisan" }, ctx);
    expect(artisan.paragraphs.slice(1)).toEqual([
      "Vous avez rendez-vous demain, vendredi 20 février à 16h30 chez Camille Exemple pour «\u00a0Prises\u00a0».",
      "Adresse : 1 Rue de l'Exemple 06000 Nice.",
    ]);
    expect(artisan.cta.url).toBe(
      "https://menao.example/pro/chantiers/22222222-2222-4222-8222-222222222222",
    );
  });

  it("visite annulée depuis l'agenda (F-333) : motif au fil de la phrase", () => {
    const data = { titre: "Prises", artisan: "Xavier", rendez_vous: "2026-07-14T07:00:00Z" };
    const meteo = notificationContent("rdv_annule", { ...data, motif: "meteo" }, ctx);
    expect(meteo.paragraphs.slice(1)).toEqual([
      "Xavier a annulé le rendez-vous du mardi 14 juillet à 09h00 pour votre projet «\u00a0Prises\u00a0», à cause de la météo.",
      "Vous pourrez convenir d'une nouvelle date avec lui depuis votre espace.",
    ]);
    expect(notificationContent("rdv_annule", { ...data, motif: "client" }, ctx).paragraphs[1]).toBe(
      "Comme vous le lui avez demandé, Xavier a annulé le rendez-vous du mardi 14 juillet à 09h00 pour votre projet «\u00a0Prises\u00a0».",
    );
    expect(notificationContent("rdv_annule", { ...data, motif: "autre" }, ctx).paragraphs[1]).toBe(
      "Xavier a annulé le rendez-vous du mardi 14 juillet à 09h00 pour votre projet «\u00a0Prises\u00a0».",
    );
  });

  it("rappel de la veille avec lien de confirmation (F-333) : client seulement", () => {
    const data = {
      ...ids,
      titre: "Prises",
      artisan: "Xavier",
      rendez_vous: "2026-02-20T15:30:00Z",
      confirmation: "Ab3_-xYz09QwErTy",
    };
    const client = notificationContent("rdv_rappel", { ...data, destinataire: "particulier" }, ctx);
    expect(client.cta).toEqual({
      label: "Confirmer ou décaler",
      url: "https://menao.example/r/Ab3_-xYz09QwErTy",
    });
    expect(client.paragraphs).toHaveLength(3);
    const artisan = notificationContent("rdv_rappel", { ...data, destinataire: "artisan" }, ctx);
    expect(artisan.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);
    const odd = notificationContent(
      "rdv_rappel",
      { ...data, destinataire: "particulier", confirmation: "../../x" },
      ctx,
    );
    expect(odd.cta.label).toBe("Voir mon chantier");
  });

  it("visite à décaler (F-333) : l'artisan propose d'autres créneaux dans la conversation", () => {
    const c = notificationContent(
      "rdv_a_decaler",
      { ...ids, titre: "Prises", client: "Claire", rendez_vous: "2026-02-20T15:30:00Z" },
      { ...ctx, firstName: "Noé" },
    );
    expect(c.subject).toBe("Visite du vendredi 20 février à décaler");
    expect(c.paragraphs[1]).toBe(
      "Claire ne pourra pas être là le vendredi 20 février à 16h30 pour «\u00a0Prises\u00a0».",
    );
    expect(c.cta).toEqual({
      label: "Proposer d'autres créneaux",
      url: `https://menao.example/pro/messages/${ids.chantier_id}`,
    });
  });

  it("annulation : motif de l'artisan en citation", () => {
    const c = notificationContent(
      "chantier_annule",
      { titre: "Prises", artisan: "Xavier", motif: "  Planning complet  " },
      ctx,
    );
    expect(c.subject).toBe("Xavier a annulé le rendez-vous");
    expect(c.quote).toBe("Planning complet");
    expect(c.cta.label).toBe("Choisir un autre artisan");
  });

  it("annulation sans autre artisan (lot 117) : retour au choix des artisans du projet", () => {
    const projectId = "33333333-3333-4333-8333-333333333333";
    const c = notificationContent(
      "chantier_annule",
      { titre: "Prises", artisan: "Xavier", project_id: projectId, nouvelle_selection: true },
      ctx,
    );
    expect(c.cta).toEqual({
      label: "Choisir d'autres artisans",
      url: `https://menao.example/recherche/${projectId}/artisans`,
    });
    // Sans le drapeau, ou sans projet : rien ne change.
    for (const data of [{ project_id: projectId }, { nouvelle_selection: true }]) {
      expect(notificationContent("chantier_annule", { titre: "Prises", ...data }, ctx).cta).toEqual(
        {
          label: "Choisir un autre artisan",
          url: "https://menao.example/mon-espace",
        },
      );
    }
  });

  it("artisan injoignable (lot 117) : le particulier est prévenu, lien vers son chantier", () => {
    const c = notificationContent(
      "artisan_injoignable",
      { artisan: "Xavier Plomberie", titre: "Réparer une fuite", chantier_id: ids.chantier_id },
      ctx,
    );
    expect(c.subject).toBe("Xavier Plomberie n'arrive pas à vous joindre");
    expect(c.paragraphs).toEqual([
      "Bonjour Camille,",
      "Xavier Plomberie a essayé de vous joindre plusieurs fois pour votre projet «\u00a0Réparer une fuite\u00a0», sans réponse. Répondez-lui dans la conversation ou rappelez-le.",
    ]);
    expect(c.cta).toEqual({
      label: "Répondre",
      url: `https://menao.example/mon-espace/chantiers/${ids.chantier_id}`,
    });
    expect(notificationContent("artisan_injoignable", {}, ctx).cta.url).toBe(
      "https://menao.example/mon-espace",
    );
  });

  it("signalement décidé (lot 117) : retenu, retenu d'office ou non retenu avec la note", () => {
    const pro = { ...ctx, firstName: "Noé" };
    const data = { request_id: ids.request_id, titre: "Réparer une fuite" };
    const confirmed = notificationContent(
      "signalement_decide",
      { ...data, confirme: true, auto: false },
      pro,
    );
    expect(confirmed.subject).toBe("Demande signalée : elle ne compte pas");
    expect(confirmed.paragraphs[1]).toBe(
      "Votre signalement pour «\u00a0Réparer une fuite\u00a0» est retenu : cette demande ne compte ni dans votre plafond du mois, ni dans votre objectif.",
    );
    expect(confirmed.cta).toEqual({
      label: "Voir la demande",
      url: `https://menao.example/pro/demandes/${ids.request_id}`,
    });
    const auto = notificationContent(
      "signalement_decide",
      { ...data, confirme: true, auto: true },
      pro,
    );
    expect(auto.subject).toBe("Demande signalée : elle ne compte pas");
    expect(auto.paragraphs[1]).toBe(
      "Sans réponse de l'équipe sous 48 heures, votre signalement pour «\u00a0Réparer une fuite\u00a0» est retenu d'office : cette demande ne compte ni dans votre plafond du mois, ni dans votre objectif.",
    );
    expect(auto.quote).toBeNull();
    const refused = notificationContent(
      "signalement_decide",
      { ...data, confirme: false, auto: false, note: "  Le client a répondu le lendemain.  " },
      pro,
    );
    expect(refused.subject).toBe("Signalement non retenu");
    expect(refused.paragraphs[1]).toBe(
      "Votre signalement pour «\u00a0Réparer une fuite\u00a0» n'est pas retenu : la demande compte.",
    );
    expect(refused.quote).toBe("Le client a répondu le lendemain.");
  });

  it("nouvelle sélection (lot 117) : artisans choisis par l'équipe, page d'envoi présélectionnée", () => {
    const projectId = "33333333-3333-4333-8333-333333333333";
    const a = "44444444-4444-4444-8444-444444444444";
    const b = "55555555-5555-4555-8555-555555555555";
    const c = notificationContent(
      "nouvelle_selection",
      {
        project_id: projectId,
        titre: "Réparer une fuite",
        artisan_ids: [a, "pas-un-uuid", b],
        artisans: ["Plomberie Fictive", "Eau Exemple"],
      },
      ctx,
    );
    expect(c.subject).toBe("De nouveaux artisans pour votre projet");
    expect(c.paragraphs[1]).toBe(
      "L'équipe MENAO a choisi pour «\u00a0Réparer une fuite\u00a0» : Plomberie Fictive, Eau Exemple. Vérifiez et envoyez votre demande : rien ne part sans vous.",
    );
    // Même adresse que sendPagePath(projectId, [a, b]) du site.
    expect(c.cta).toEqual({
      label: "Voir la sélection",
      url: `https://menao.example/recherche/${projectId}/envoyer?artisan=${a}&artisan=${b}`,
    });
    expect(notificationContent("nouvelle_selection", {}, ctx).cta.url).toBe(
      "https://menao.example/mon-espace",
    );
  });

  it("annulation par le client (F-11, F-12) : demande ou chantier, motif et commentaire", () => {
    const pro = { ...ctx, firstName: "Xavier" };
    const demande = notificationContent(
      "demande_annulee",
      {
        client: "Camille",
        metier: "Électricien",
        ville: "Nice",
        raison: "autre_artisan",
        message: "  Trouvé plus près.  ",
      },
      pro,
    );
    expect(demande.subject).toBe("Camille a annulé sa demande");
    expect(demande.paragraphs.slice(1)).toEqual([
      "Camille a annulé sa demande de chantier (Électricien, à Nice) : vous n'avez plus à y répondre.",
      "Motif : un autre artisan a été choisi.",
    ]);
    expect(demande.quote).toBe("Trouvé plus près.");
    expect(demande.cta).toEqual({
      label: "Voir mes demandes",
      url: "https://menao.example/pro/demandes",
    });

    const chantier = notificationContent(
      "chantier_annule",
      {
        ...ids,
        destinataire: "artisan",
        titre: "Prises",
        client: "Camille",
        raison: "plus_besoin",
      },
      pro,
    );
    expect(chantier.subject).toBe("Camille a annulé le chantier");
    expect(chantier.paragraphs.slice(1)).toEqual([
      `Camille a annulé le chantier ${quoted("Prises")} : le rendez-vous est annulé.`,
      "Motif : les travaux ne sont plus nécessaires.",
    ]);
    expect(chantier.quote).toBeNull();
    expect(chantier.cta).toEqual({
      label: "Voir le chantier",
      url: `https://menao.example/pro/chantiers/${ids.chantier_id}`,
    });
  });

  it("devis reçu, refusé, modification demandée : numéro, montant, motif et message", () => {
    const quoteId = "33333333-3333-4333-8333-333333333333";
    const recu = notificationContent(
      "devis_recu",
      {
        ...ids,
        quote_id: quoteId,
        titre: "Prises",
        artisan: "Xavier",
        numero: "DEVIS-2026-0001",
        montant_ttc: 33000,
      },
      ctx,
    );
    expect(recu.subject).toBe("Nouveau devis disponible pour votre chantier !");
    expect(recu.paragraphs[1]).toContain(
      `Xavier vous a envoyé son devis n° DEVIS-2026-0001 pour votre projet ${quoted("Prises")}, d'un montant de 330,00`,
    );
    expect(recu.cta).toEqual({
      label: "Voir le devis",
      url: `https://menao.example/mon-espace/devis/${quoteId}`,
    });

    const refuse = notificationContent(
      "devis_refuse",
      {
        ...ids,
        titre: "Prises",
        client: "Camille",
        numero: "DEVIS-2026-0001-v2",
        motif: "trop_cher",
        message: " Budget dépassé. ",
      },
      { ...ctx, firstName: "Xavier" },
    );
    expect(refuse.subject).toBe("Camille a refusé votre devis");
    expect(refuse.paragraphs.slice(1)).toEqual([
      `Camille a refusé votre devis n° DEVIS-2026-0001-v2 pour ${quoted("Prises")}.`,
      "Motif indiqué : prix trop élevé.",
    ]);
    expect(refuse.quote).toBe("Budget dépassé.");
    expect(refuse.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);

    const modification = notificationContent(
      "devis_modification",
      {
        ...ids,
        titre: "Prises",
        client: "Camille",
        numero: "DEVIS-2026-0001",
        message: "Une prise de plus.",
      },
      { ...ctx, firstName: "Xavier" },
    );
    expect(modification.subject).toBe("Camille demande une modification de votre devis");
    expect(modification.quote).toBe("Une prise de plus.");
    expect(modification.cta).toEqual({
      label: "Modifier le devis",
      url: `https://menao.example/pro/chantiers/${ids.chantier_id}/devis`,
    });
  });

  it("devis signé : client, numéro, montant et lien vers le chantier", () => {
    const signe = notificationContent(
      "devis_signe",
      { ...ids, titre: "Prises", client: "Camille", numero: "DEVIS-2026-0001", montant_ttc: 33000 },
      { ...ctx, firstName: "Xavier" },
    );
    expect(signe.subject).toBe("Camille a signé votre devis");
    expect(signe.paragraphs[1]).toContain(
      `Camille a signé votre devis n° DEVIS-2026-0001 pour ${quoted("Prises")}, d'un montant de 330,00`,
    );
    expect(signe.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);
  });

  it("avenant reçu, signé, refusé (ADR 0488) : numéro, montant ou moins-value, liens", () => {
    const amendmentId = "44444444-4444-4444-8444-444444444444";
    const data = {
      ...ids,
      amendment_id: amendmentId,
      titre: "Sol",
      numero: "DEVIS-2026-0041",
      avenant: 1,
      montant_ttc: 25520,
      sens: "plus",
      jours: -1,
    };
    const recu = notificationContent("avenant_recu", { ...data, artisan: "Xavier" }, ctx);
    expect(recu.subject).toBe("Xavier vous propose un avenant");
    expect(recu.paragraphs[1]).toBe(
      `Xavier vous propose l'avenant n°\u00a01 au devis n°\u00a0DEVIS-2026-0041 pour votre projet ${quoted("Sol")}, pour un montant de 255,20\u00a0€ TTC.`,
    );
    expect(recu.paragraphs[2]).toContain("Planning : 1\u00a0jour de travaux en moins.");
    expect(recu.cta.url).toBe(`https://menao.example/mon-espace/chantiers/${ids.chantier_id}`);

    const signe = notificationContent(
      "avenant_signe",
      { ...data, client: "Camille", montant_ttc: 11000, sens: "moins" },
      { ...ctx, firstName: "Xavier" },
    );
    expect(signe.subject).toBe("Camille a signé votre avenant");
    expect(signe.paragraphs[1]).toBe(
      `Camille a signé l'avenant n°\u00a01 au devis n°\u00a0DEVIS-2026-0041 pour ${quoted("Sol")}, pour une moins-value de 110,00\u00a0€ TTC.`,
    );
    expect(signe.cta.url).toBe(
      `https://menao.example/pro/chantiers/${ids.chantier_id}/avenants/${amendmentId}`,
    );

    const refuse = notificationContent(
      "avenant_refuse",
      { ...data, client: "Camille" },
      { ...ctx, firstName: "Xavier" },
    );
    expect(refuse.subject).toBe("Camille a refusé votre avenant");
    expect(refuse.paragraphs[2]).toBe(
      "Les travaux de l'avenant ne sont pas à faire. Le devis signé reste inchangé.",
    );
  });

  it("acompte d'un avenant reçu (ADR 0490) : par carte ou noté, sans montant, lien vers l'avenant", () => {
    const amendmentId = "44444444-4444-4444-8444-444444444444";
    const data = {
      ...ids,
      amendment_id: amendmentId,
      destinataire: "artisan",
      titre: "Sol",
      client: "Camille",
      avenant: 2,
      facture: "FAC-2027-0002",
    };
    const carte = notificationContent("acompte_avenant_paye", data, {
      ...ctx,
      firstName: "Xavier",
    });
    expect(carte.subject).toBe("Acompte de l'avenant n°\u00a02 reçu");
    expect(carte.title).toBe("Acompte de l'avenant n°\u00a02 reçu");
    expect(carte.paragraphs[1]).toBe(
      `Camille a payé l'acompte de l'avenant n°\u00a02 pour ${quoted("Sol")}, directement sur votre compte Stripe.`,
    );
    expect(carte.paragraphs[2]).toContain("FAC-2027-0002");
    expect(carte.cta.url).toBe(
      `https://menao.example/pro/chantiers/${ids.chantier_id}/avenants/${amendmentId}`,
    );
    expect([carte.subject, carte.preview, ...carte.paragraphs].join(" ")).not.toMatch(/€/);

    const note = notificationContent("acompte_avenant_paye", { ...data, moyen: "virement" }, ctx);
    expect(note.paragraphs[1]).toBe(
      `Le règlement de l'acompte de l'avenant n°\u00a02 pour ${quoted("Sol")} est noté.`,
    );
    expect(notificationContent("acompte_avenant_paye", {}, ctx).subject).toBe(
      "Acompte de l'avenant reçu",
    );
  });

  it("acompte payé : version artisan (Stripe, date à confirmer) et version client", () => {
    const data = { ...ids, titre: "Prises", client: "Camille", artisan: "Xavier", montant: 9900 };
    const artisan = notificationContent(
      "acompte_paye",
      { ...data, destinataire: "artisan" },
      { ...ctx, firstName: "Xavier" },
    );
    expect(artisan.subject).toBe("Chantier validé ! Confirmez la date de démarrage");
    expect(artisan.paragraphs[1]).toContain("directement sur votre compte Stripe");
    expect(artisan.cta).toEqual({
      label: "Confirmer la date de démarrage",
      url: `https://menao.example/pro/chantiers/${ids.chantier_id}`,
    });
    const client = notificationContent("acompte_paye", { ...data, destinataire: "client" }, ctx);
    expect(client.subject).toBe("Votre acompte est bien payé");
    expect(client.paragraphs[1]).toContain("a bien été payé à Xavier");
    expect(client.cta.url).toBe(`https://menao.example/mon-espace/chantiers/${ids.chantier_id}`);
  });

  it("suivi du chantier (F-22) : démarrage planifié ou déplacé, travaux terminés", () => {
    const data = { ...ids, titre: "Prises", artisan: "Xavier" };
    // 22 octobre 2026, 8 h à Paris (heure d'été).
    const planned = notificationContent(
      "chantier_planifie",
      { ...data, demarrage: "2026-10-22T06:00:00+00:00" },
      ctx,
    );
    expect(planned.subject).toBe("Démarrage des travaux le jeudi 22 octobre à 08h00");
    expect(planned.paragraphs[1]).toBe(
      `Xavier a confirmé le démarrage des travaux pour ${quoted("Prises")} : le jeudi 22 octobre à 08h00.`,
    );
    expect(planned.cta.url).toBe(`https://menao.example/mon-espace/chantiers/${ids.chantier_id}`);
    const moved = notificationContent(
      "demarrage_modifie",
      { ...data, demarrage: "2026-10-26T13:30:00Z" },
      ctx,
    );
    expect(moved.subject).toBe("Démarrage des travaux déplacé au lundi 26 octobre à 14h30");
    // Jours de travaux modifiés dans l'agenda (ADR 0401).
    const days = notificationContent(
      "travaux_modifies",
      {
        ...data,
        jours: [
          { debut: "2026-12-08T07:00:00Z", fin: "2026-12-08T16:00:00Z" },
          { debut: "2026-12-09T07:00:00Z", fin: "2026-12-09T11:00:00Z" },
        ],
      },
      ctx,
    );
    expect(days.subject).toBe("Jours de travaux mis à jour : à partir du mardi 8 décembre");
    expect(days.paragraphs.slice(2)).toEqual([
      "Mardi 8 décembre, de 08h00 à 17h00",
      "Mercredi 9 décembre, de 08h00 à 12h00",
    ]);
    expect(days.cta.url).toBe(`https://menao.example/mon-espace/chantiers/${ids.chantier_id}`);
    // « En route » (ADR 0403).
    const onTheWay = notificationContent(
      "artisan_en_route",
      { ...data, minutes: 25, arrivee: "2026-12-01T13:25:00Z" },
      ctx,
    );
    expect(onTheWay.subject).toBe("Votre artisan arrive vers 14h25");
    expect(onTheWay.paragraphs[1]).toContain("arrivée prévue vers 14h25");
    const none = notificationContent("travaux_modifies", { ...data, jours: [] }, ctx);
    expect(none.subject).toBe("Les jours de vos travaux ont changé");
    const done = notificationContent("travaux_termines", { ...data, photos: 6 }, ctx);
    expect(done.subject).toBe(`Travaux terminés pour ${quoted("Prises")}`);
    expect(done.title).toBe("Travaux terminés !");
    expect(done.paragraphs[1]).toContain("Xavier a déclaré terminés les travaux");
  });

  it("nouveautés du journal (F-12) : photos et messages regroupés, lien vers le suivi", () => {
    const data = { ...ids, titre: "Prises", artisan: "Jean" };
    const c = notificationContent("chantier_nouveautes", { ...data, photos: 6, messages: 1 }, ctx);
    expect(c.title).toBe("Du nouveau sur votre chantier !");
    expect(c.subject).toBe(`Du nouveau sur votre chantier ${quoted("Prises")}`);
    expect(c.paragraphs[1]).toBe(
      `Jean a ajouté 6 nouvelles photos et 1 nouveau message dans le suivi de votre chantier ${quoted("Prises")}.`,
    );
    expect(c.cta).toEqual({
      label: "Voir le suivi du chantier",
      url: `https://menao.example/mon-espace/chantiers/${ids.chantier_id}`,
    });
    expect(
      notificationContent("chantier_nouveautes", { ...data, photos: 1, messages: 0 }, ctx).preview,
    ).toBe("Jean a ajouté 1 nouvelle photo.");
    expect(notificationContent("chantier_nouveautes", { ...data, messages: 2 }, ctx).preview).toBe(
      "Jean a ajouté 2 nouveaux messages.",
    );
  });

  it("réception (F-25, F-26) : PV signé, réserves émises citées, lien vers le chantier", () => {
    const data = { ...ids, titre: "Prises", client: "Camille", numero: "PV-2026-R01" };
    const signed = notificationContent("pv_signe", data, { ...ctx, firstName: "Xavier" });
    expect(signed.subject).toBe(`Réception validée pour ${quoted("Prises")}`);
    expect(signed.paragraphs[1]).toContain("sans réserves");
    expect(signed.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);
    const reserves = notificationContent(
      "reserves_emises",
      { ...data, reserves: "Plinthe à repeindre." },
      { ...ctx, firstName: "Xavier" },
    );
    expect(reserves.subject).toBe("Réserves émises par Camille");
    expect(reserves.quote).toBe("Plinthe à repeindre.");
    expect(reserves.cta.label).toBe("Voir les réserves");
    const done = notificationContent(
      "travaux_termines",
      { ...ids, titre: "Prises", artisan: "Jean" },
      ctx,
    );
    expect(done.cta).toEqual({
      label: "Valider la réception",
      url: `https://menao.example/mon-espace/chantiers/${ids.chantier_id}`,
    });
  });

  it("levée des réserves (F-26) : signalée, confirmée, relance", () => {
    const data = { ...ids, titre: "Prises", artisan: "Jean", client: "Camille" };
    const signaled = notificationContent(
      "levee_signalee",
      { ...data, message: "Plinthe repeinte." },
      ctx,
    );
    expect(signaled.subject).toBe("Jean a levé les réserves : confirmez");
    expect(signaled.quote).toBe("Plinthe repeinte.");
    expect(signaled.cta).toEqual({
      label: "Confirmer la levée",
      url: `https://menao.example/mon-espace/chantiers/${ids.chantier_id}`,
    });
    const confirmed = notificationContent("levee_confirmee", data, { ...ctx, firstName: "Jean" });
    expect(confirmed.paragraphs[1]).toContain("Camille a confirmé la levée des réserves");
    expect(confirmed.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);
    expect(notificationContent("levee_relance", data, ctx).subject).toBe(
      "Rappel : confirmez la levée des réserves",
    );
  });

  it("solde payé (F-32) : artisan et client, chantier clôturé", () => {
    const data = { ...ids, titre: "Prises", artisan: "Jean", client: "Camille", montant: 23100 };
    const artisan = notificationContent(
      "solde_paye",
      { ...data, destinataire: "artisan" },
      { ...ctx, firstName: "Jean" },
    );
    expect(artisan.subject).toBe(`Solde reçu pour ${quoted("Prises")}`);
    expect(artisan.paragraphs[1]).toContain("directement sur votre compte Stripe");
    expect(artisan.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);
    const client = notificationContent("solde_paye", { ...data, destinataire: "client" }, ctx);
    expect(client.subject).toBe("Votre chantier est terminé");
    expect(client.paragraphs[1]).toContain("a bien été payé à Jean");
    expect(client.paragraphs[3]).toContain("Votre avis est précieux");
    expect(client.cta).toEqual({
      label: "Noter Jean",
      url: `https://menao.example/mon-espace/chantiers/${ids.chantier_id}/avis`,
    });
  });

  it("litiges (F-42) : signalement à l'autre partie, décision, réponse du support", () => {
    const opened = notificationContent(
      "litige_ouvert",
      { ...ids, titre: "Prises", destinataire: "artisan", categorie: "malfacon" },
      ctx,
    );
    expect(opened.paragraphs[1]).toBe(
      `Votre client a signalé un problème (malfaçon) sur le chantier ${quoted("Prises")}.`,
    );
    expect(opened.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);
    const ticket = "8f14e45f-ceea-4e7a-9b1a-3a5d1c2b7e90";
    const closed = notificationContent(
      "litige_clos",
      {
        ...ids,
        titre: "Prises",
        destinataire: "client",
        decision: "annulation",
        ticket_id: ticket,
      },
      ctx,
    );
    expect(closed.paragraphs[1]).toContain("le chantier est annulé");
    expect(closed.cta.url).toBe(`https://menao.example/signalements/${ticket}`);
    const reply = notificationContent(
      "reponse_support",
      { titre: "Litige : Prises", ticket_id: ticket },
      ctx,
    );
    expect(reply.cta).toEqual({
      label: "Lire la réponse",
      url: `https://menao.example/signalements/${ticket}`,
    });
  });

  it("réponse à un déclarant sans compte (ADR 0140) : le texte dans l'e-mail, lien vers Contact", () => {
    const reply = notificationContent(
      "reponse_contact",
      {
        titre: "Candidature partenaire : Agence Exemple",
        message: "Bonjour, merci pour votre candidature.",
      },
      ctx,
    );
    expect(reply.subject).toBe("Réponse de l'équipe MENAO à votre message");
    expect(reply.title).toBe("L'équipe MENAO vous a répondu");
    expect(reply.quote).toBe("Bonjour, merci pour votre candidature.");
    expect(reply.paragraphs.slice(1)).toEqual([
      `Voici la réponse de l'équipe MENAO à votre message ${quoted("Candidature partenaire : Agence Exemple")} :`,
    ]);
    expect(reply.cta).toEqual({ label: "Nous écrire", url: "https://menao.example/contact" });
    expect(reply.postscript).toBe(
      "Pour poursuivre l'échange, écrivez-nous depuis la page Contact, en reprenant l'objet de ce message.",
    );
  });

  it("réponse de l'équipe à un autre échange (contact, dossier) : lien vers « Mes échanges »", () => {
    const ticket = "8f14e45f-ceea-4e7a-9b1a-3a5d1c2b7e90";
    const reply = notificationContent(
      "reponse_support",
      { titre: "Question sur un devis", ticket_id: ticket, type: "contact" },
      ctx,
    );
    expect(reply.subject).toBe("Réponse de l'équipe MENAO à votre message");
    expect(reply.paragraphs.slice(1)).toEqual([
      `L'équipe MENAO a répondu à votre message ${quoted("Question sur un devis")}.`,
      "Vous pouvez lui répondre depuis « Mes échanges avec MENAO ».",
    ]);
    expect(reply.cta).toEqual({
      label: "Lire la réponse",
      url: `https://menao.example/echanges/${ticket}`,
    });
  });

  it("réponse de l'équipe avec son texte (F-261) : citée dans l'e-mail, lien vers l'échange", () => {
    const ticket = "8f14e45f-ceea-4e7a-9b1a-3a5d1c2b7e90";
    const reply = notificationContent(
      "reponse_support",
      { titre: "Litige", ticket_id: ticket, type: "litige", message: "Nous revenons vers vous." },
      ctx,
    );
    expect(reply.quote).toBe("Nous revenons vers vous.");
    expect(reply.paragraphs.slice(1)).toEqual([
      `Voici la réponse de l'équipe MENAO à votre signalement ${quoted("Litige")} :`,
    ]);
    expect(reply.postscript).toBe("Vous pouvez lui répondre depuis la page du signalement.");
    expect(reply.cta).toEqual({
      label: "Lire la réponse",
      url: `https://menao.example/signalements/${ticket}`,
    });
  });

  it("réponse à une demande de suppression (F-261) : texte dans l'e-mail, réponse par Contact", () => {
    const reply = notificationContent(
      "reponse_support",
      {
        titre: "Suppression du compte",
        ticket_id: "8f14e45f-ceea-4e7a-9b1a-3a5d1c2b7e90",
        type: "suppression_compte",
        message: "Votre compte a été effacé.",
      },
      ctx,
    );
    expect(reply.quote).toBe("Votre compte a été effacé.");
    expect(reply.cta).toEqual({ label: "Nous écrire", url: "https://menao.example/contact" });
    expect(reply.postscript).toBe(
      "Pour nous répondre, écrivez-nous depuis la page Contact, en reprenant l'objet de ce message.",
    );
  });

  it("messagerie (F-40) : messages groupés, lien vers la conversation, sans leur contenu", () => {
    const one = notificationContent(
      "nouveaux_messages",
      { ...ids, titre: "Prises", auteur: "Camille", destinataire: "artisan", messages: 1 },
      { ...ctx, firstName: "Jean" },
    );
    expect(one.subject).toBe("Nouveau message de Camille");
    expect(one.cta.url).toBe(`https://menao.example/pro/messages/${ids.chantier_id}`);
    const many = notificationContent(
      "nouveaux_messages",
      { ...ids, titre: "Prises", auteur: "Jean", destinataire: "client", messages: 3 },
      ctx,
    );
    expect(many.subject).toBe("3 nouveaux messages de Jean");
    expect(many.paragraphs[1]).toContain(`3 messages à propos du chantier ${quoted("Prises")}`);
    expect(many.cta.url).toBe(`https://menao.example/mon-espace/messages/${ids.chantier_id}`);
  });

  it("avis (F-28) : avis reçu par l'artisan, relance du client", () => {
    const data = { ...ids, titre: "Prises", artisan: "Jean", client: "Camille", score: 95 };
    const received = notificationContent("avis_recu", data, { ...ctx, firstName: "Jean" });
    expect(received.subject).toBe("Nouvel avis de Camille");
    expect(received.paragraphs[2]).toContain("une seule fois");
    expect(received.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);
    const reminder = notificationContent("avis_relance", data, ctx);
    expect(reminder.subject).toBe("MENAO a besoin de vous !");
    expect(reminder.preview).toContain("votre expérience avec Jean");
    expect(reminder.paragraphs[1]).toContain(`Jean a terminé votre chantier ${quoted("Prises")}`);
    expect(reminder.cta).toEqual({
      label: "Noter Jean",
      url: `https://menao.example/mon-espace/chantiers/${ids.chantier_id}/avis`,
    });
    expect(notificationContent("avis_relance", {}, ctx).cta).toEqual({
      label: "Donner mon avis",
      url: "https://menao.example/mon-espace",
    });
  });

  it("gamification (F-24) : badge débloqué et niveau atteint, vers « Mon niveau »", () => {
    const badge = notificationContent("badge_debloque", { badge: "Pro du nettoyage" }, ctx);
    expect(badge.subject).toBe("Nouveau badge débloqué !");
    expect(badge.preview).toContain(quoted("Pro du nettoyage"));
    expect(badge.cta.url).toBe("https://menao.example/pro/grade");
    const level = notificationContent(
      "niveau_atteint",
      { niveau: 5, recompense: "Ensemble de chantier MENAO" },
      ctx,
    );
    expect(level.subject).toBe("Vous avez atteint le niveau 5 !");
    expect(level.cta.label).toBe("Réclamer ma récompense");
    expect(notificationContent("niveau_atteint", { niveau: 2 }, ctx).cta.label).toBe(
      "Voir mon niveau",
    );
  });

  it("rappel du planning : jours écoulés, lien vers « Mes disponibilités »", () => {
    const reminder = notificationContent("planning_relance", { jours: 9 }, ctx);
    expect(reminder.subject).toBe("Votre planning est-il à jour ?");
    expect(reminder.paragraphs[1]).toBe(
      "Votre planning n'a pas été mis à jour depuis 9\u00a0jours.",
    );
    expect(reminder.paragraphs[2]).toContain(`appui sur ${quoted("Mon planning est à jour")}`);
    expect(reminder.paragraphs[3]).toContain("score MENAO");
    expect(reminder.cta).toEqual({
      label: "Mettre à jour mon planning",
      url: "https://menao.example/pro/agenda/disponibilites",
    });
    const never = notificationContent("planning_relance", { jours: null }, ctx);
    expect(never.preview).toBe("Vous n'avez pas encore confirmé votre planning sur MENAO.");
  });

  it("attestation URSSAF à renouveler : son expiration suspend l'artisan (ADR 0115)", () => {
    const urssaf = notificationContent(
      "document_a_renouveler",
      { document: "urssaf", jours: 20 },
      ctx,
    );
    expect(urssaf.subject).toBe(
      "Votre attestation de vigilance URSSAF ou MSA expire dans 20\u00a0jours",
    );
    expect(urssaf.paragraphs[2]).toContain("suspendu automatiquement");
  });

  it("radiation : motif cité, accès aux chantiers et factures, contact", () => {
    const radie = notificationContent("compte_radie", { motif: "Faux documents" }, ctx);
    expect(radie.subject).toBe("Votre compte MENAO a été radié");
    expect(radie.quote).toBe("Faux documents");
    expect(radie.paragraphs[2]).toContain("chantiers en cours");
    expect(radie.cta).toEqual({
      label: "Écrire à l'équipe MENAO",
      url: "https://menao.example/contact",
    });
  });

  it("relances de l'inscription artisan : texte selon l'étape et l'état du dossier", () => {
    const url = "https://menao.example/pro/onboarding";
    const first = notificationContent("inscription_relance", { etape: 1, pret: false }, ctx);
    expect(first.subject).toBe("Votre inscription MENAO n'est pas terminée");
    expect(first.cta).toEqual({ label: "Reprendre mon inscription", url });
    expect(notificationContent("inscription_relance", { etape: 2 }, ctx).subject).toBe(
      "Vos documents en photo, depuis votre téléphone",
    );
    const last = notificationContent("inscription_relance", { etape: 3 }, ctx);
    expect(last.subject).toBe("Dernier rappel : votre profil MENAO attend sa vérification");
    expect(last.paragraphs.at(-1)).toContain("dernier rappel");
    const ready = notificationContent("inscription_relance", { etape: 2, pret: true }, ctx);
    expect(ready.subject).toBe("Votre dossier MENAO est prêt : envoyez-le");
    expect(ready.cta).toEqual({ label: "Envoyer mon dossier", url });
    const more = notificationContent("inscription_relance", { etape: 1, complement: true }, ctx);
    expect(more.subject).toBe("Votre dossier MENAO attend vos compléments");
    // Données absentes ou inattendues : première relance.
    expect(notificationContent("inscription_relance", { etape: "x" }, ctx).subject).toBe(
      first.subject,
    );
  });

  it("créneaux proposés puis créneau choisi (ADR 0222)", () => {
    const proposed = notificationContent(
      "creneaux_proposes",
      {
        artisan: "Dupont Plomberie",
        creneaux: ["2026-11-10T08:00:00Z", "2026-11-10T13:00:00Z", "pas une date"],
      },
      ctx,
    );
    expect(proposed.subject).toBe("Dupont Plomberie vous propose 2 créneaux");
    expect(proposed.paragraphs[1]).toContain("le mardi 10 novembre à 09h00");
    expect(proposed.cta).toEqual({
      label: "Choisir mon créneau",
      url: "https://menao.example/mon-espace",
    });
    const chosen = notificationContent(
      "creneau_choisi",
      { chantier_id: "22222222-2222-4222-8222-222222222222", rendez_vous: "2026-11-10T08:00:00Z" },
      ctx,
    );
    expect(chosen.subject).toBe("Rendez-vous fixé le mardi 10 novembre à 09h00");
    expect(chosen.cta?.url).toBe(
      "https://menao.example/pro/chantiers/22222222-2222-4222-8222-222222222222",
    );
  });

  it("demande envoyée : délai de réponse habituel de chaque artisan (ADR 0221)", () => {
    const content = notificationContent(
      "demande_envoyee",
      {
        titre: "Fuite",
        nb: 2,
        delais: [
          { nom: "Rapide Plomberie", tranche: "deux_heures" },
          { nom: "Autre", tranche: "inconnue" },
          { nom: "  ", tranche: "journee" },
        ],
      },
      ctx,
    );
    expect(content.paragraphs).toContain("Rapide Plomberie répond en général en moins de 2 h.");
    expect(content.paragraphs.at(-1)).toBe(
      "C'est une indication tirée de ses réponses passées, pas un engagement.",
    );
    const none = notificationContent("demande_envoyee", { titre: "Fuite", nb: 1 }, ctx);
    expect(none.paragraphs.join(" ")).not.toContain("répond en général");
  });

  it("demande envoyée : « Suivre ma demande » ouvre la demande (F-267)", () => {
    const sent = notificationContent(
      "demande_envoyee",
      { titre: "Fuite", nb: 1, project_id: "33333333-3333-4333-8333-333333333333" },
      ctx,
    );
    expect(sent.cta?.url).toBe(
      "https://menao.example/recherche/33333333-3333-4333-8333-333333333333/artisans",
    );
    expect(notificationContent("demande_envoyee", { nb: 1 }, ctx).cta?.url).toBe(
      "https://menao.example/mon-espace",
    );
  });

  it("relances de l'inscription : étapes manquantes listées, sans Kbis exigé (ADR 0219)", () => {
    const withSteps = notificationContent(
      "inscription_relance",
      { etape: 1, manque: ["charte", "documents", "inconnue"] },
      ctx,
    );
    expect(withSteps.paragraphs).toContain("Il vous reste : la charte qualité et vos documents.");
    const photos = notificationContent("inscription_relance", { etape: 2 }, ctx);
    expect(photos.paragraphs.join(" ")).toContain("le Kbis n'est demandé que si");
  });

  it("relance d'activation (ADR 0219) : paiements puis formule, dernier rappel à la troisième", () => {
    const both = notificationContent(
      "activation_relance",
      { etape: 1, manque: ["paiements", "formule"] },
      ctx,
    );
    expect(both.subject).toBe("Votre entreprise est vérifiée : terminez votre inscription");
    expect(both.paragraphs[1]).toContain("activer vos paiements");
    expect(both.paragraphs[1]).toContain("choisir votre formule");
    expect(both.cta).toEqual({
      label: "Activer mes paiements",
      url: "https://menao.example/pro/onboarding/paiements",
    });
    const plan = notificationContent("activation_relance", { etape: 2, manque: ["formule"] }, ctx);
    expect(plan.cta).toEqual({
      label: "Choisir ma formule",
      url: "https://menao.example/pro/onboarding/formule",
    });
    const last = notificationContent("activation_relance", { etape: 3, manque: ["formule"] }, ctx);
    expect(last.subject).toBe("Dernier rappel : votre profil MENAO n'est pas encore visible");
  });

  it("relance de finalisation (ADR 0219) : compte Google ou Apple, deux relances", () => {
    const first = notificationContent("finalisation_relance", { etape: 1 }, ctx);
    expect(first.subject).toBe("Votre compte MENAO n'est pas terminé");
    expect(first.cta).toEqual({
      label: "Terminer mon compte",
      url: "https://menao.example/finaliser-compte",
    });
    expect(notificationContent("finalisation_relance", { etape: 2 }, ctx).subject).toBe(
      "Dernier rappel : votre compte MENAO n'est pas terminé",
    );
  });

  it("relances d'une demande sans réponse (ADR 0156) : à 24 h, puis dernier rappel à 48 h", () => {
    const requestId = "11111111-1111-4111-8111-111111111111";
    const data = {
      request_id: requestId,
      etape: 1,
      titre: "Fuite sous l'évier",
      ville: "Nice",
      client: "Camille",
      expire_le: "2026-10-24T08:00:00Z",
    };
    const first = notificationContent("demande_relance", data, ctx);
    expect(first.subject).toBe("Une demande attend votre réponse");
    expect(first.paragraphs[1]).toBe(
      `Camille attend votre réponse pour son projet ${quoted("Fuite sous l'évier")} à Nice.`,
    );
    expect(first.paragraphs[2]).toContain("avant le samedi 24 octobre à 10h00");
    const january = { ...data, expire_le: "2027-01-01T08:00:00Z" };
    expect(notificationContent("demande_relance", january, ctx).paragraphs[2]).toContain(
      "avant le vendredi 1er janvier à 09h00",
    );
    expect(first.cta).toEqual({
      label: "Répondre à la demande",
      url: `https://menao.example/pro/demandes/${requestId}`,
    });
    expect(notificationContent("demande_relance", { ...data, etape: 2 }, ctx).subject).toBe(
      "Dernier rappel : une demande attend votre réponse",
    );
    expect(notificationContent("demande_relance", {}, ctx).cta.url).toBe(
      "https://menao.example/pro/demandes",
    );
  });

  it("abonnement impayé (ADR 0158) : J+3, J+7, puis profil retiré à J+15", () => {
    const first = notificationContent("abonnement_impaye", { etape: 1 }, ctx);
    expect(first.subject).toBe("Le paiement de votre abonnement MENAO a échoué");
    expect(first.cta).toEqual({
      label: "Mettre à jour mon paiement",
      url: "https://menao.example/pro/onboarding/formule",
    });
    expect(notificationContent("abonnement_impaye", { etape: 2 }, ctx).subject).toBe(
      "Rappel : le paiement de votre abonnement MENAO a échoué",
    );
    const last = notificationContent("abonnement_impaye", { etape: 3 }, ctx);
    expect(last.subject).toBe("Votre profil MENAO n'apparaît plus dans les recherches");
    expect(last.paragraphs[2]).toContain("redevient visible automatiquement");
  });

  it("engagement d'un an (ADR 0383) : fin d'essai, reconduction et arrêt, sans surprise", () => {
    const trial = notificationContent(
      "essai_fin_proche",
      {
        etape: 7,
        formule: "Premium",
        periodicite: "mensuel",
        montant_centimes: 50000,
        premier_paiement: "2027-03-15",
        fin_engagement: "2028-03-14",
      },
      ctx,
    );
    expect(trial.subject).toBe("Votre essai gratuit MENAO se termine dans 7 jours");
    expect(trial.paragraphs[1]?.replace(/\s/g, " ")).toBe(
      "Formule Premium, 500,00 € HT par mois. Premier prélèvement le 15 mars 2027. Votre abonnement d'un an court ensuite jusqu'au 14 mars 2028.",
    );
    expect(trial.cta.url).toBe("https://menao.example/pro/onboarding/formule/arreter");
    expect(notificationContent("essai_fin_proche", { etape: 1 }, ctx).subject).toBe(
      "Votre essai gratuit MENAO se termine demain",
    );

    const renewal = notificationContent(
      "abonnement_reconduction",
      { echeance: "2028-03-15", date_limite: "2027-12-14" },
      ctx,
    );
    expect(renewal.subject).toBe("Votre abonnement MENAO se renouvelle le 15 mars 2028");
    expect(renewal.paragraphs[2]).toContain("au plus tard le 14 décembre 2027");

    const stop = notificationContent("abonnement_arret", { fin: "2028-03-14" }, ctx);
    expect(stop.subject).toBe("Votre arrêt est enregistré");
    expect(stop.paragraphs[1]).toBe(
      "Votre abonnement prend fin le 14 mars 2028. Votre fiche reste en ligne jusqu'à cette date.",
    );
    expect(
      notificationContent("abonnement_arret", { fin: "2027-03-14", essai: true }, ctx)
        .paragraphs[1],
    ).toContain("rien ne vous sera prélevé");
  });

  it("suspension pour deux plaintes de clients (ADR 0158)", () => {
    const content = notificationContent("compte_suspendu", { par: "plaintes" }, ctx);
    expect(content.subject).toBe("Votre profil MENAO est suspendu le temps d'une vérification");
    expect(content.paragraphs[1]).toContain("Deux de vos clients");
  });

  it("demande sans réponse (ADR 0156) : d'autres artisans proposés au client", () => {
    const projectId = "22222222-2222-4222-8222-222222222222";
    const data = { project_id: projectId, titre: "Douche", ville: "Nice", tous_refus: false };
    const content = notificationContent("demande_sans_reponse", data, ctx);
    expect(content.paragraphs[1]).toContain("n'ont pas répondu dans les 72 heures");
    expect(content.paragraphs[2]).toContain("du secteur de Nice");
    expect(content.cta).toEqual({
      label: "Choisir d'autres artisans",
      url: `https://menao.example/recherche/${projectId}/artisans`,
    });
    expect(
      notificationContent("demande_sans_reponse", { ...data, tous_refus: true }, ctx).paragraphs[1],
    ).toContain("n'ont pas pu donner suite");
    // Demande directe (ADR 0198) : un seul artisan contacté.
    const one = { ...data, artisans: 1 };
    expect(notificationContent("demande_sans_reponse", one, ctx).paragraphs[1]).toContain(
      "L'artisan contacté pour votre projet",
    );
    expect(notificationContent("demande_sans_reponse", one, ctx).preview).toBe(
      "L'artisan contacté n'a pas répondu à temps.",
    );
    expect(
      notificationContent("demande_sans_reponse", { ...one, tous_refus: true }, ctx).paragraphs[1],
    ).toContain("n'a pas pu donner suite");
  });

  it("relance « Paiement en attente » : acompte à régler, lien vers le chantier", () => {
    const data = { ...ids, titre: "Prises", artisan: "Jean" };
    const reminder = notificationContent("acompte_relance", data, ctx);
    expect(reminder.subject).toBe("Paiement en attente");
    expect(reminder.paragraphs[1]).toContain(`devis de Jean pour ${quoted("Prises")}`);
    expect(reminder.paragraphs[2]).toContain("directement sur le compte de l'artisan");
    expect(reminder.cta).toEqual({
      label: "Payer l'acompte",
      url: `https://menao.example/mon-espace/chantiers/${ids.chantier_id}`,
    });
  });

  describe("notifications ajoutées par l'audit (ADR 0183)", () => {
    const quoteId = "33333333-3333-4333-8333-333333333333";
    const projectId = "44444444-4444-4444-8444-444444444444";

    it("demande envoyée : nombre d'artisans, délai de réponse, lien vers la demande", () => {
      const c = notificationContent(
        "demande_envoyee",
        { project_id: projectId, titre: "Refaire la salle de bain", nb: 3 },
        ctx,
      );
      expect(c.subject).toBe("Votre demande a été envoyée à 3 artisans");
      expect(c.paragraphs[1]).toBe(
        `Votre demande pour ${quoted("Refaire la salle de bain")} a bien été envoyée à 3 artisans vérifiés.`,
      );
      expect(c.paragraphs[2]).toContain("72 heures");
      expect(c.cta.url).toBe(
        "https://menao.example/recherche/44444444-4444-4444-8444-444444444444/artisans",
      );
      expect(notificationContent("demande_envoyee", { nb: 1 }, ctx).subject).toBe(
        "Votre demande a été envoyée à 1 artisan",
      );
    });

    it("dossier envoyé : accusé de réception, renvoi après complément", () => {
      expect(notificationContent("dossier_envoye", {}, ctx).subject).toBe(
        "Votre dossier MENAO est bien reçu",
      );
      const again = notificationContent("dossier_envoye", { renvoi: true }, ctx);
      expect(again.subject).toBe("Votre dossier complété est bien reçu");
      expect(again.cta.url).toBe("https://menao.example/pro/onboarding");
      // Inscription progressive (ADR 0376) : les attestations se déposent après l'envoi.
      expect(again.paragraphs.join(" ")).toContain("Vous pouvez les ajouter à tout moment");
      expect(again.paragraphs.join(" ")).not.toContain("ne peuvent plus être modifiés");
    });

    it("dossier envoyé : rappel des attestations manquantes, quatre au plus (ADR 0376)", () => {
      const first = notificationContent(
        "inscription_relance",
        { phase: "attestations", etape: 1, manque: ["decennale", "urssaf"] },
        ctx,
      );
      expect(first.subject).toBe("Il manque vos attestations pour mettre votre fiche en ligne");
      expect(first.paragraphs.join(" ")).toContain("votre attestation d'assurance décennale");
      expect(first.paragraphs.join(" ")).toContain("votre attestation de vigilance URSSAF");
      expect(first.paragraphs.join(" ")).not.toContain("responsabilité civile");
      expect(first.cta).toEqual({
        label: "Déposer mes attestations",
        url: "https://menao.example/pro/onboarding/attestations",
      });
      const last = notificationContent(
        "inscription_relance",
        { phase: "attestations", etape: 4, manque: ["rc_pro"] },
        ctx,
      );
      expect(last.subject).toBe("Dernier rappel : votre fiche MENAO n'est pas encore en ligne");
      expect(last.paragraphs.at(-1)).toContain("dernier rappel");
    });

    it("devis sans réponse : relance après envoi, puis avant la fin de validité", () => {
      const data = { ...ids, quote_id: quoteId, titre: "Prises", artisan: "Jean" };
      const later = notificationContent("devis_relance", { ...data, moment: "sans_reponse" }, ctx);
      expect(later.subject).toBe("Le devis de Jean vous attend");
      expect(later.cta.url).toBe(`https://menao.example/mon-espace/devis/${quoteId}`);
      const soon = notificationContent(
        "devis_relance",
        { ...data, moment: "expire_bientot", date_fin: "2026-11-05" },
        ctx,
      );
      expect(soon.subject).toBe("Votre devis expire le jeudi 5 novembre");
      expect(soon.paragraphs[2]).toContain("demander une nouvelle version");
    });

    it("devis au client de l'artisan (ADR 0480) : lien sécurisé, mot de l'artisan, devis signé", () => {
      const lien = "a".repeat(64);
      const data = {
        quote_id: quoteId,
        titre: "Séjour",
        artisan: "Paul",
        numero: "D-2026-0007",
        montant_ttc: 660000,
        date_fin: "2026-12-24",
        lien,
      };
      const sent = notificationContent(
        "devis_client",
        { ...data, moment: "envoi", message: "Merci pour la visite." },
        ctx,
      );
      expect(sent.subject).toBe("Votre devis de Paul");
      expect(sent.cta.url).toBe(`https://menao.example/devis/${lien}`);
      expect(sent.quote).toBe("Merci pour la visite.");
      expect(sent.paragraphs[1]).toContain("valable jusqu'au jeudi 24 décembre");
      expect(sent.paragraphs[2]).toContain("sans créer de compte");
      const late = notificationContent("devis_client", { ...data, moment: "sans_reponse" }, ctx);
      expect(late.subject).toBe("Le devis de Paul vous attend");
      const signed = notificationContent("devis_client", { ...data, moment: "signe" }, ctx);
      expect(signed.title).toBe("Votre devis est signé");
      // Jeton absent ou mal formé : jamais de lien construit avec.
      const bad = notificationContent(
        "devis_client",
        { ...data, lien: "../x", moment: "envoi" },
        ctx,
      );
      expect(bad.cta.url).toBe("https://menao.example/");
      const html = renderNotification("devis_client", { ...data, moment: "envoi" }, ctx);
      expect(html.text).toContain("un artisan vous a envoyé un devis avec MENAO");
      expect(html.text).not.toContain("Gérer mes e-mails");
    });

    it("avenant au client de l'artisan (ADR 0488) : lien sécurisé, montant, planning, puis signé", () => {
      const lien = "b".repeat(64);
      const data = {
        titre: "Séjour",
        artisan: "Paul",
        numero: "D-2026-0007",
        avenant: 2,
        montant_ttc: 25520,
        sens: "plus",
        jours: 2,
        lien,
      };
      const sent = notificationContent("devis_client", { ...data, moment: "avenant" }, ctx);
      expect(sent.subject).toBe("Paul vous propose un avenant");
      expect(sent.cta).toEqual({
        label: "Voir et signer l'avenant",
        url: `https://menao.example/devis/${lien}`,
      });
      expect(sent.paragraphs[1]).toBe(
        `Paul vous propose l'avenant n°\u00a02 au devis n°\u00a0D-2026-0007 pour ${quoted("Séjour")}, pour un montant de 255,20\u00a0€ TTC.`,
      );
      expect(sent.paragraphs[2]).toContain("Planning : 2\u00a0jours de travaux en plus.");
      const signed = notificationContent("devis_client", { ...data, moment: "avenant_signe" }, ctx);
      expect(signed.title).toBe("Votre avenant est signé");
      expect(signed.preview).toBe("L'avenant n°\u00a02 au devis n°\u00a0D-2026-0007 est signé.");
    });

    it("payer depuis le lien (ADR 0491) : facture, relance et reçu au client, bouton « Payer »", () => {
      const lien = "c".repeat(64);
      const invoiceId = "00000000-0000-4000-8000-0000000000f1";
      const data = { titre: "Séjour", artisan: "LB Exemple", lien, montant: 145200 };
      const facture = notificationContent(
        "devis_client",
        { ...data, moment: "facture", tranche: "situation", situation: 1, echeance: "2027-01-14" },
        ctx,
      );
      expect(facture.subject).toBe("LB Exemple : situation n°\u00a01 à régler");
      expect(facture.paragraphs[1]).toContain("à régler avant le jeudi 14 janvier");
      expect(facture.paragraphs[2]).toContain("sans créer de compte");
      expect(facture.paragraphs[3]).toBe("Le paiement est versé directement à LB Exemple.");
      expect(facture.cta).toEqual({
        label: "Payer 1\u202f452,00\u00a0€",
        url: `https://menao.example/devis/${lien}`,
      });
      const relance = notificationContent(
        "devis_client",
        { ...data, moment: "relance_paiement", tranche: "acompte", montant: 84000 },
        ctx,
      );
      expect(relance.subject).toBe("Rappel : acompte à régler");
      expect(relance.cta.label).toBe("Payer 840,00\u00a0€");
      expect(relance.cta.url).toBe(`https://menao.example/devis/${lien}`);
      const recu = notificationContent(
        "devis_client",
        { ...data, moment: "recu", tranche: "situation", situation: 1, invoice_id: invoiceId },
        ctx,
      );
      expect(recu.title).toBe("Paiement reçu");
      expect(recu.cta.url).toBe(`https://menao.example/devis/${lien}/factures/${invoiceId}/pdf`);
      // Jeton mal formé : jamais de lien construit avec.
      const bad = notificationContent(
        "devis_client",
        { ...data, lien: "../x", moment: "recu", invoice_id: invoiceId },
        ctx,
      );
      expect(bad.cta.url).toBe("https://menao.example/");
    });

    it("virement annoncé et situation payée : l'artisan vérifie, la copie d'équipe sans montant", () => {
      const data = {
        ...ids,
        titre: "Séjour",
        client: "M. Roux",
        tranche: "acompte",
        montant: 84000,
      };
      const annonce = notificationContent("virement_annonce", data, { ...ctx, firstName: "Paul" });
      expect(annonce.subject).toBe("M. Roux dit avoir fait un virement");
      expect(annonce.preview).toBe("Acompte, 840,00\u00a0€. Vérifiez votre compte puis confirmez.");
      expect(annonce.cta.url).toBe("https://menao.example/pro/argent");
      const copie = notificationContent("virement_annonce", { ...data, montant: undefined }, ctx);
      expect([copie.subject, copie.preview, ...copie.paragraphs].join(" ")).not.toMatch(/€/);
      const payee = notificationContent(
        "situation_payee",
        { ...ids, titre: "Séjour", client: "Hélène", situation: 1, montant: 145200 },
        ctx,
      );
      expect(payee.subject).toBe("Hélène a payé 1\u202f452,00\u00a0€");
      expect(payee.preview).toBe(
        "Situation n°\u00a01, par carte. L'argent arrive sur votre compte Stripe.",
      );
      expect(payee.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);
    });

    it("virement de Stripe parti, arrivé, refusé (F-498)", () => {
      const data = { virement: "po_1", montant: 165430, arrivee: "2027-01-04", compte: "4417" };
      const parti = notificationContent("virement_parti", data, ctx);
      expect(parti.subject).toBe("1\u202f654,30\u00a0€ en route vers votre banque");
      expect(parti.preview).toBe("Arrivée prévue le lundi 4 janvier.");
      expect(parti.cta.url).toBe("https://menao.example/pro/argent/solde");
      const arrive = notificationContent("virement_arrive", data, ctx);
      expect(arrive.subject).toBe("1\u202f654,30\u00a0€ arrivés sur votre compte");
      expect(arrive.preview).toBe("Sur votre compte •••• 4417.");
      const refuse = notificationContent("virement_refuse", data, ctx);
      expect(refuse.subject).toBe("Virement de 1\u202f654,30\u00a0€ refusé par votre banque");
      expect(refuse.paragraphs.join(" ")).toContain("Votre argent n'est pas perdu");
    });

    it("avoir créé après un remboursement fait dans Stripe (lot 118)", () => {
      const c = notificationContent(
        "avoir_remboursement",
        {
          ...ids,
          titre: "Faux plafond",
          facture: "FAC-2027-0042",
          avoir: "AV-2027-0007",
          montant: 30000,
        },
        ctx,
      );
      expect(c.subject).toBe("Avoir créé : remboursement de 300,00\u00a0€");
      expect(c.paragraphs.join(" ")).toContain("l'avoir AV-2027-0007 sur la facture FAC-2027-0042");
      expect(c.cta.url).toBe("https://menao.example/pro/factures");
    });

    it("relance d'un devis : le mot de l'artisan est joint", () => {
      const c = notificationContent(
        "devis_relance",
        {
          quote_id: quoteId,
          titre: "Prises",
          artisan: "Jean",
          moment: "sans_reponse",
          message: "Je reste joignable.",
        },
        ctx,
      );
      expect(c.quote).toBe("Je reste joignable.");
    });

    it("devis expiré : l'artisan est prévenu, sans promettre ce qu'il ne peut pas faire", () => {
      const c = notificationContent(
        "devis_expire",
        { ...ids, quote_id: quoteId, titre: "Prises", client: "Dominique", date_fin: "2026-11-05" },
        { ...ctx, firstName: "Noé" },
      );
      expect(c.subject).toBe(`Votre devis pour ${quoted("Prises")} a expiré`);
      expect(c.paragraphs[1]).toContain("depuis le jeudi 5 novembre");
      expect(c.paragraphs[2]).toContain("il peut vous demander une nouvelle version");
      expect(c.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);
    });

    it("réponse à un avis : la réponse de l'artisan en citation", () => {
      const c = notificationContent(
        "avis_reponse",
        { ...ids, titre: "Prises", artisan: "Jean", reponse: "Merci pour votre confiance !" },
        ctx,
      );
      expect(c.subject).toBe("Jean a répondu à votre avis");
      expect(c.quote).toBe("Merci pour votre confiance !");
      expect(c.cta.url).toBe(`https://menao.example/mon-espace/chantiers/${ids.chantier_id}`);
    });

    it("démarrage demain : rappel au client et à l'artisan (adresse)", () => {
      const data = { ...ids, titre: "Prises", demarrage: "2026-11-05T07:30:00Z" };
      const client = notificationContent(
        "demarrage_rappel",
        { ...data, destinataire: "client", artisan: "Jean" },
        ctx,
      );
      expect(client.subject).toBe("Démarrage des travaux demain à 08h30");
      expect(client.paragraphs[1]).toBe(
        `Jean commence les travaux de ${quoted("Prises")} demain, jeudi 5 novembre à 08h30.`,
      );
      const pro = notificationContent(
        "demarrage_rappel",
        { ...data, destinataire: "artisan", client: "Dominique", adresse: "1 rue Fictive, Nice" },
        ctx,
      );
      expect(pro.paragraphs).toContain("Adresse : 1 rue Fictive, Nice.");
      expect(pro.cta.url).toBe(`https://menao.example/pro/chantiers/${ids.chantier_id}`);
    });

    it("filleul validé : le parrain est prévenu, sans parler d'abonnement (règle 10)", () => {
      const c = notificationContent("filleul_valide", { filleul: "Plomberie Fictive" }, ctx);
      expect(c.subject).toBe("Plomberie Fictive a rejoint MENAO");
      const all = [c.subject, c.preview, ...c.paragraphs].join(" ");
      expect(all).not.toMatch(/abonnement|mois offert/i);
      expect(c.cta.url).toBe("https://menao.example/pro/partager?onglet=parrainage");
    });
  });

  it("données manquantes ou invalides : textes génériques, jamais «\u00a0undefined\u00a0»", () => {
    for (const type of NOTIFICATION_TYPES) {
      const c = notificationContent(
        type,
        { request_id: "pas-un-uuid", rendez_vous: "n'importe" },
        {
          siteUrl: "https://menao.example",
          firstName: null,
        },
      );
      const all = [c.subject, c.preview, c.title, ...c.paragraphs, c.cta.url].join(" ");
      expect(all, type).not.toMatch(/undefined|null|NaN|pas-un-uuid/);
      expect(c.paragraphs[0]).toBe("Bonjour,");
    }
    expect(notificationContent("nouvelle_demande", {}, ctx).cta.url).toBe(
      "https://menao.example/pro/demandes",
    );
  });
});

describe("dossier et documents de l'artisan (F-50, F-51)", () => {
  const pro = { ...ctx, firstName: "Noé" };

  it("dossier validé : étapes restantes pour être visible, ou profil visible", () => {
    const pending = notificationContent(
      "dossier_valide",
      { abonnement: false, paiements: false },
      pro,
    );
    expect(pending.subject).toBe("Votre dossier MENAO est validé");
    expect(pending.paragraphs[2]).toBe(
      "Pour apparaître dans les recherches des particuliers, il vous reste à choisir votre formule d'abonnement et à activer vos paiements.",
    );
    expect(pending.cta).toEqual({
      label: "Terminer mon inscription",
      url: "https://menao.example/pro/onboarding",
    });
    const visible = notificationContent(
      "dossier_valide",
      { abonnement: true, paiements: true },
      pro,
    );
    expect(visible.paragraphs[2]).toContain("Votre profil est maintenant visible");
    expect(visible.cta).toEqual({
      label: "Accéder à mon espace pro",
      url: "https://menao.example/pro/tableau-de-bord",
    });
  });

  it("dossier refusé ou complément demandé : message de l'équipe en citation", () => {
    const refused = notificationContent("dossier_refuse", { motif: "Kbis illisible" }, pro);
    expect(refused.subject).toBe("Votre dossier MENAO n'a pas été validé");
    expect(refused.quote).toBe("Kbis illisible");
    expect(refused.cta.url).toBe("https://menao.example/pro/onboarding");
    const more = notificationContent("dossier_complement", { motif: "RC Pro à jour" }, pro);
    expect(more.subject).toBe("Complément demandé pour votre dossier MENAO");
    expect(more.quote).toBe("RC Pro à jour");
    expect(more.cta.label).toBe("Compléter mon dossier");
  });

  it("échéance d'un document : J-30, J-15, J-7 (urgent), suspension annoncée pour les assurances", () => {
    const soon = notificationContent(
      "document_a_renouveler",
      { document: "decennale", date_fin: "2026-10-29", jours: 20 },
      pro,
    );
    expect(soon.subject).toBe(
      "Votre attestation d'assurance décennale expire le jeudi 29 octobre (dans 20\u00a0jours)",
    );
    expect(soon.title).toBe("Pensez à renouveler votre document");
    // J-15 (ADR 0122) : relance simple, pas encore « urgente ».
    const mid = notificationContent(
      "document_a_renouveler",
      { document: "urssaf", date_fin: "2026-10-24", jours: 15 },
      pro,
    );
    expect(mid.subject.startsWith("Votre ")).toBe(true);
    expect(mid.title).toBe("Pensez à renouveler votre document");
    expect(soon.paragraphs[2]).toContain("votre profil sera suspendu automatiquement");
    expect(soon.cta).toEqual({
      label: "Déposer le nouveau document",
      url: "https://menao.example/pro/onboarding/documents",
    });
    const urgent = notificationContent(
      "document_a_renouveler",
      { document: "rc_pro", date_fin: "2026-10-16", jours: 5 },
      pro,
    );
    expect(urgent.subject).toBe(
      "Urgent : votre attestation de responsabilité civile professionnelle expire le vendredi 16 octobre (dans 5\u00a0jours)",
    );
    const tomorrow = notificationContent(
      "document_a_renouveler",
      { document: "identite", date_fin: "2026-10-12", jours: 1 },
      pro,
    );
    expect(tomorrow.subject).toBe("Urgent : votre pièce d'identité du dirigeant expire demain");
    expect(tomorrow.paragraphs[2]).not.toContain("suspendu");
  });

  it("copie à l'équipe : entreprise, document, échéance et lien vers le suivi", () => {
    const team = notificationContent(
      "document_a_renouveler_equipe",
      { document: "decennale", date_fin: "2026-10-29", jours: 20, entreprise: "I.P.M" },
      { ...ctx, firstName: "Alex" },
    );
    expect(team.subject).toBe("Document à renouveler : I.P.M");
    expect(team.paragraphs[1]).toBe(
      "I.P.M doit renouveler son attestation d'assurance décennale, qui expire le jeudi 29 octobre (dans 20\u00a0jours).",
    );
    expect(team.cta).toEqual({
      label: "Voir les échéances",
      url: "https://menao.example/admin/conformite/echeances",
    });
  });

  it("suspension, refus d'un renouvellement et levée de la suspension", () => {
    const suspended = notificationContent("compte_suspendu", { documents: ["decennale"] }, pro);
    expect(suspended.subject).toBe("Votre profil MENAO est suspendu");
    expect(suspended.paragraphs[1]).toBe(
      "Votre profil est suspendu car un document obligatoire n'est plus à jour : attestation d'assurance décennale.",
    );
    const refused = notificationContent(
      "document_refuse",
      { document: "decennale", motif: "Attestation illisible" },
      pro,
    );
    expect(refused.subject).toBe("Document refusé : attestation d'assurance décennale");
    expect(refused.quote).toBe("Attestation illisible");
    const back = notificationContent("compte_reactive", { visible: true }, pro);
    expect(back.preview).toBe("Vous apparaissez de nouveau dans les recherches.");
    expect(notificationContent("compte_reactive", { visible: false }, pro).paragraphs[2]).toContain(
      "vérifiez votre formule et vos paiements",
    );
  });

  it("alertes de l'équipe (ADR 0050) : nouveau ticket, dossier à vérifier, ticket en retard", () => {
    const ticket = notificationContent(
      "equipe_nouveau_ticket",
      { ticket_id: ids.request_id, type: "litige", objet: "Fuite non réparée" },
      pro,
    );
    expect(ticket.subject).toBe("Nouveau ticket : litige sur un chantier");
    expect(ticket.quote).toBe("Fuite non réparée");
    expect(ticket.cta).toEqual({
      label: "Ouvrir le ticket",
      url: `https://menao.example/admin/tickets/${ids.request_id}`,
    });
    const dossier = notificationContent(
      "equipe_dossier_a_verifier",
      { artisan_id: ids.chantier_id, entreprise: "PEINTURE EXEMPLE" },
      pro,
    );
    expect(dossier.subject).toBe("Dossier artisan à vérifier : PEINTURE EXEMPLE");
    expect(dossier.cta.url).toBe(`https://menao.example/admin/artisans/${ids.chantier_id}`);
    const candidate = notificationContent(
      "equipe_nouvelle_candidature",
      {
        candidate_id: ids.request_id,
        prenom: "Marc",
        nom: "Exemple",
        secteur: "Cannes",
        cv: false,
      },
      pro,
    );
    expect(candidate.subject).toBe("Nouvelle candidature de commercial : Marc Exemple");
    expect(candidate.paragraphs.join(" ")).toContain(
      "Marc Exemple, secteur Cannes, vient de postuler",
    );
    expect(candidate.paragraphs.join(" ")).toContain("sans CV");
    expect(candidate.cta.url).toBe(`https://menao.example/admin/candidats/${ids.request_id}`);
    const urssaf = notificationContent("conseiller_urssaf", { expire_le: "2027-07-04" }, pro);
    expect(urssaf.subject).toBe("Votre attestation Urssaf est à renouveler");
    expect(urssaf.paragraphs.join(" ")).toContain("plus valable après le");
    expect(urssaf.cta.url).toBe("https://menao.example/commercial/demarrer");
    const prime = notificationContent(
      "conseiller_prime",
      { kind: "validation", entreprise: "BAINS & CO", montant_centimes: 11000 },
      pro,
    );
    expect(prime.subject).toBe("BAINS & CO est validé : +110\u00a0€");
    expect(prime.cta.url).toBe("https://menao.example/commercial/gains");
    // Présentation ouverte et livre d'or (ADR 0673).
    const livret = notificationContent(
      "conseiller_livret",
      { entreprise: "MARCO BAINS", prospect_id: ids.request_id, artisan_id: null },
      pro,
    );
    expect(livret.subject).toBe("MARCO BAINS a ouvert votre présentation");
    expect(livret.cta.url).toBe(`https://menao.example/commercial/prospects/${ids.request_id}`);
    const mot = notificationContent(
      "conseiller_mot",
      { auteur: "Karim", entreprise: "K PEINTURE" },
      pro,
    );
    expect(mot.subject).toBe("Un mot de Karim pour vous");
    expect(mot.paragraphs.join(" ")).toContain("Karim (K PEINTURE)");
    expect(mot.cta.url).toBe("https://menao.example/commercial/livre-dor");
    expect(
      notificationContent("conseiller_mot", { auteur: "Mickaël", bravo: true }, pro).subject,
    ).toBe("Un bravo de Mickaël");
    expect(
      notificationContent("conseiller_prime", { kind: "abonnement", entreprise: "X" }, pro).subject,
    ).toBe("X devient abonné");
    // Conseiller salarié (ADR 0645) : la nouvelle, jamais de prime ni de gains.
    for (const [type, kind] of [
      ["conseiller_prime", "validation"],
      ["conseiller_prime", "abonnement"],
      ["conseiller_contact", null],
      ["conseiller_semaine", null],
    ] as const) {
      const mail = notificationContent(
        type,
        { kind, entreprise: "X", source: "pub", valides: 2, salarie: true },
        pro,
      );
      expect(JSON.stringify(mail)).not.toMatch(/prime|gains|resultats/i);
    }
    const relance = notificationContent(
      "conseiller_relance",
      { entreprise: "THERMO", jours: 3, etapes: ["decennale"] },
      pro,
    );
    expect(relance.subject).toBe("THERMO bloqué depuis 3\u00a0jours");
    expect(relance.preview).toContain("Il manque : décennale.");
    expect(
      notificationContent("conseiller_fin_essai", { entreprise: "OLIVIERS", jours: 7 }, pro)
        .subject,
    ).toBe("Fin d'essai dans 7\u00a0jours : OLIVIERS");
    expect(notificationContent("conseiller_lien", { entreprise: "PAILLON" }, pro).cta.url).toBe(
      "https://menao.example/commercial/inscriptions",
    );
    const hot = notificationContent(
      "conseiller_contact",
      { entreprise: "RIQUIER", source: "pub" },
      pro,
    );
    expect(hot.subject).toBe("Contact chaud : RIQUIER");
    expect(hot.preview).toContain("prime publicité");
    expect(hot.cta.url).toBe("https://menao.example/commercial/contacts-chauds");
    expect(notificationContent("conseiller_annonce", { titre: "Nouveaux prix" }, pro).subject).toBe(
      "Annonce MENAO : Nouveaux prix",
    );
    const week = notificationContent(
      "conseiller_semaine",
      {
        semaine: "2027-02-01",
        valides: 3,
        objectif: 3,
        conseils: [
          { title: "Le matin", text: "Vos inscriptions viennent avant 10 h.", source: "Mardi" },
        ],
      },
      pro,
    );
    expect(week.paragraphs).toContain("1. Le matin : Vos inscriptions viennent avant 10 h.");
    expect(week.cta.url).toBe("https://menao.example/commercial/semaine");
    const releve = notificationContent(
      "conseiller_releve",
      { statement_id: ids.request_id, total_centimes: 14000, primes: 2 },
      pro,
    );
    expect(releve.subject).toBe("Votre relevé est prêt : 140,00\u00a0€");
    expect(releve.paragraphs.join(" ")).toContain("(2 primes)");
    expect(releve.cta.url).toBe(
      `https://menao.example/commercial/resultats/releve/${ids.request_id}`,
    );
    expect(notificationContent("conseiller_releve", {}, pro).subject).toBe("Votre relevé est prêt");
    const late = notificationContent(
      "equipe_ticket_en_retard",
      { ticket_id: ids.request_id, type: "contact", objet: null },
      pro,
    );
    expect(late.subject).toBe("Ticket en retard : message de la page Contact");
    expect(late.quote).toBeNull();
    // Sans identifiant : la boîte de réception.
    expect(notificationContent("equipe_ticket_en_retard", {}, pro).cta.url).toBe(
      "https://menao.example/admin/tickets",
    );
  });

  it("assistante au-delà du coût prévu : un seul message pour l'équipe (F-511)", () => {
    const row = (n: number) => ({ entreprise: `Artisan ${n}`, cout_centimes: 3000 + n });
    const one = notificationContent("equipe_cout_assistante", { artisans: [row(1)] }, pro);
    expect(one.subject).toBe("L'assistante coûte cher chez un artisan");
    expect(one.paragraphs.at(-1)).toBe("Artisan 1 : 30,01\u00a0€");
    expect(one.cta.url).toBe("https://menao.example/admin/abonnements/recharges");
    const many = notificationContent(
      "equipe_cout_assistante",
      { artisans: Array.from({ length: 12 }, (_, n) => row(n)) },
      pro,
    );
    expect(many.subject).toBe("L'assistante coûte cher chez 12 artisans");
    expect(many.paragraphs.at(-1)).toBe("Et 2 de plus.");
    expect(many.paragraphs).toHaveLength(13);
  });

  it("accès au compte suspendu puis rétabli par l'équipe (ADR 0048)", () => {
    const blocked = notificationContent("acces_suspendu", { motif: "Fraude au paiement." }, pro);
    expect(blocked.subject).toBe("L'accès à votre compte MENAO est suspendu");
    expect(blocked.quote).toBe("Fraude au paiement.");
    expect(blocked.cta).toEqual({
      label: "Écrire à l'équipe MENAO",
      url: "https://menao.example/contact",
    });
    const back = notificationContent("acces_retabli", {}, pro);
    expect(back.subject).toBe("L'accès à votre compte MENAO est rétabli");
    expect(back.cta).toEqual({ label: "Me connecter", url: "https://menao.example/connexion" });
  });

  it("suspension décidée par l'équipe (ADR 0047) : motif cité, contact ; levée par l'équipe", () => {
    const suspended = notificationContent(
      "compte_suspendu",
      { par: "equipe", motif: "Plaintes répétées de clients." },
      pro,
    );
    expect(suspended.subject).toBe("Votre profil MENAO est suspendu");
    expect(suspended.preview).toBe("L'équipe MENAO a suspendu votre profil.");
    expect(suspended.paragraphs[1]).toBe("L'équipe MENAO a suspendu votre profil, pour ce motif :");
    expect(suspended.quote).toBe("Plaintes répétées de clients.");
    expect(suspended.paragraphs.join(" ")).not.toContain("assurance");
    expect(suspended.cta).toEqual({
      label: "Écrire à l'équipe MENAO",
      url: "https://menao.example/contact",
    });
    const back = notificationContent("compte_reactive", { par: "equipe", visible: true }, pro);
    expect(back.paragraphs[1]).toBe("L'équipe MENAO a levé la suspension de votre profil.");
    expect(back.paragraphs[2]).toContain("Vous apparaissez de nouveau dans les recherches");
  });
});

describe("rendu HTML et texte", () => {
  it("HTML complet, en français, avec le bouton et l'aperçu ; texte avec le lien", () => {
    const email = renderNotification(
      "rdv_fixe",
      { ...ids, titre: "Prises", artisan: "Xavier", rendez_vous: "2026-02-20T15:30:00Z" },
      ctx,
    );
    expect(email.subject).toBe("Rendez-vous fixé le vendredi 20 février à 16h30");
    expect(email.html.startsWith("<!DOCTYPE html")).toBe(true);
    expect(email.html).toContain('lang="fr"');
    expect(email.html).toContain(
      `href="https://menao.example/mon-espace/chantiers/${ids.chantier_id}"`,
    );
    expect(email.html).toContain("Votre rendez-vous est fixé");
    // Bandeau (avec le logo), à l'heure de l'envoi, et mètre, servis par le site.
    expect(email.html).toMatch(
      /src="https:\/\/menao\.example\/images\/email\/bay-(dawn|day|evening|night)\.jpg"/,
    );
    expect(email.html).toContain('src="https://menao.example/images/email/tape.png"');
    // Outlook pour Windows : la feuille entière tient dans un tableau de 560 px, ouvert puis fermé.
    const sheet =
      /<!--\[if mso\]><table [^>]*width="560"[^>]*><tr><td><!\[endif\]-->(<table .*<\/table>)<!--\[if mso\]><\/td><\/tr><\/table><!\[endif\]-->/s.exec(
        email.html,
      )?.[1] ?? "";
    expect(sheet).toContain("Votre rendez-vous est fixé");
    expect(sheet).toContain("tape.png");
    expect(sheet.split("<table").length).toBe(sheet.split("</table>").length);
    expect(email.html).toContain('alt="MENAO"');
    expect(email.text).toContain(
      `Voir mon chantier : https://menao.example/mon-espace/chantiers/${ids.chantier_id}`,
    );
    expect(email.text).toBe(
      plainText(
        notificationContent(
          "rdv_fixe",
          { ...ids, titre: "Prises", artisan: "Xavier", rendez_vous: "2026-02-20T15:30:00Z" },
          ctx,
        ),
        `${EMAIL_FOOTER}\nGérer mes e-mails : https://menao.example/notifications`,
      ),
    );
    // Lien vers les préférences d'e-mail en pied de page (ADR 0219).
    expect(email.html).toContain('href="https://menao.example/notifications"');
  });

  it("échappe les données saisies par les utilisateurs", () => {
    const email = renderNotification(
      "chantier_annule",
      { titre: "<script>alert(1)</script>", artisan: "Xavier", motif: '"><img src=x>' },
      ctx,
    );
    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<img src=x>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.text).toContain("«\u00a0<script>alert(1)</script>\u00a0»");
  });
});

describe("cohérence avec la base", () => {
  it("les types de notification correspondent exactement à l'enum public.notification_type", () => {
    expect([...Constants.public.Enums.notification_type].sort()).toEqual(
      [...NOTIFICATION_TYPES].sort(),
    );
  });
});

describe("push d'un message (F-41, ADR 0201)", () => {
  const chantierId = "22222222-2222-4222-8222-222222222222";

  it("auteur en titre, texte en corps, conversation de l'espace du destinataire", () => {
    expect(
      messagePushContent({
        chantierId,
        auteur: "Camille",
        destinataire: "artisan",
        kind: "texte",
        apercu: "Bonjour,\n le portail sera ouvert dès 8 h.",
      }),
    ).toEqual({
      title: "Camille",
      body: "Bonjour, le portail sera ouvert dès 8 h.",
      link: `/pro/messages/${chantierId}`,
    });
    expect(
      messagePushContent({
        chantierId,
        auteur: null,
        destinataire: "client",
        kind: "texte",
        apercu: "Ok",
      }),
    ).toEqual({ title: "Votre artisan", body: "Ok", link: `/mon-espace/messages/${chantierId}` });
  });

  it("vocal, créneaux et demande de photos nommés (F-331)", () => {
    const body = (kind: string) =>
      messagePushContent({
        chantierId,
        auteur: "Camille",
        destinataire: "client",
        kind,
        apercu: null,
      }).body;
    expect(body("vocal")).toBe("Message vocal");
    expect(body("creneaux")).toBe("Propose des créneaux de visite");
    expect(body("demande_photos")).toBe("Demande des photos");
  });

  it("texte long coupé, pièces jointes nommées", () => {
    const long = messagePushContent({
      chantierId,
      auteur: "Camille",
      destinataire: "artisan",
      kind: "texte",
      apercu: "a".repeat(180),
    });
    expect(long.body).toHaveLength(140);
    expect(long.body.endsWith("…")).toBe(true);
    const photo = { chantierId, auteur: "X", destinataire: "client", apercu: null };
    expect(messagePushContent({ ...photo, kind: "photo" }).body).toBe("Photo");
    expect(messagePushContent({ ...photo, kind: "fichier" }).body).toBe("Fichier joint");
  });
});

describe("récapitulatif du matin de Manon (ADR 0230)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Tim" };

  it("chiffres de la veille, motifs des rappels, lien vers les tickets", () => {
    const c = notificationContent(
      "equipe_recap_camille",
      {
        appels: 5,
        minutes: 18,
        hors_horaires: 3,
        rappels: 2,
        motifs: ["question sur les formules", "litige avec un client"],
        rendez_vous: 1,
        demandes_preparees: 2,
        demandes_validees: 1,
      },
      ctx,
    );
    expect(c.subject).toBe("Manon : 5 appels depuis hier");
    expect(c.paragraphs).toEqual([
      "Bonjour Tim,",
      "5 appels (18 minutes), dont 3 hors des horaires d'accueil.",
      "2 demandes de rappel à traiter dans les tickets.",
      "1 rendez-vous pris avec un commercial.",
      "2 demandes de travaux préparées, dont 1 déjà envoyée par le particulier.",
    ]);
    expect(c.quote).toBe("Motifs des rappels : question sur les formules ; litige avec un client");
    expect(c.cta.url).toBe("https://menao.example/admin/tickets");
  });

  it("seulement ce qui s'est passé", () => {
    const c = notificationContent("equipe_recap_camille", { rappels: 1 }, ctx);
    expect(c.paragraphs).toEqual([
      "Bonjour Tim,",
      "1 demande de rappel à traiter dans les tickets.",
    ]);
    expect(c.subject).toBe("Le récapitulatif de Manon");
    expect(c.quote).toBeNull();
  });
});

describe("minutes de voix des agents IA (ADR 0231)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Jean" };

  it("alerte à 80 % : minutes restantes et incluses, lien vers les agents", () => {
    const c = notificationContent(
      "agents_minutes_80",
      { minutes_restantes: 60, minutes_incluses: 300 },
      ctx,
    );
    expect(c.subject).toBe("Il vous reste 60 minutes de voix ce mois-ci");
    expect(c.paragraphs[1]).toBe(
      "Vous avez utilisé 80 % des minutes de voix (300 minutes) incluses dans votre formule ce mois-ci.",
    );
    expect(c.cta.url).toBe("https://menao.example/pro/onboarding/formule#agents");
  });

  it("minutes épuisées : les messages seulement", () => {
    const c = notificationContent("agents_minutes_epuisees", { minutes_incluses: 300 }, ctx);
    expect(c.subject).toBe("Vos minutes de voix sont épuisées");
    expect(c.paragraphs[2]).toContain("seuls le nom et le numéro");
  });
});

describe("appels pris au téléphone (ADR 0232)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Paul" };

  it("rendez-vous : date, prénom et commune, jamais le numéro", () => {
    const c = notificationContent(
      "secretaire_message",
      {
        type: "rendez_vous",
        prenom: "Léa",
        commune: "Antibes",
        motif: "Fuite sous l'évier",
        rendez_vous: "2026-11-10T09:00:00Z",
      },
      ctx,
    );
    expect(c.title).toBe("Nouveau rendez-vous");
    expect(c.paragraphs[1]).toContain("(Léa, Antibes)");
    expect(c.quote).toBe("Fuite sous l'évier");
    expect(c.cta.url).toBe("https://menao.example/pro/secretaire");
  });

  it("message urgent", () => {
    const c = notificationContent(
      "secretaire_message",
      { type: "message", prenom: "Marc", motif: "Plus d'eau chaude", urgent: true },
      ctx,
    );
    expect(c.subject).toBe("Urgent : nouveau message de Marc");
    expect(c.title).toBe("Message urgent");
  });

  it("ouvre la fiche de l'appel quand elle est connue (F-423)", () => {
    const c = notificationContent("secretaire_message", { type: "message", appel_id: "abc" }, ctx);
    expect(c.cta.url).toBe("https://menao.example/pro/secretaire/appels/abc");
  });

  it("appel non pris : à rappeler, sans numéro dans le message (F-423)", () => {
    const paused = notificationContent(
      "secretaire_message",
      { type: "manque", raison: "pause", appel_id: "abc" },
      ctx,
    );
    expect(paused.title).toBe("Appel à rappeler");
    expect(paused.paragraphs[1]).toContain("pendant la pause");
    expect(paused.cta.url).toBe("https://menao.example/pro/secretaire/appels/abc");
    const hungUp = notificationContent("secretaire_message", { type: "manque" }, ctx);
    expect(hungUp.paragraphs[1]).toContain("raccroché");
  });

  it("ligne encore renvoyée hors formule : le code qui la débranche (F-423)", () => {
    const c = notificationContent("secretaire_message", { type: "ligne", code: "##004#" }, ctx);
    expect(c.title).toBe("Votre ligne est encore renvoyée");
    expect(c.paragraphs[2]).toContain("##004#");
  });
});

describe("rendez-vous changé par le client au téléphone (F-425, ADR 0593)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Paul" };
  const data = {
    appel_id: "abc",
    prenom: "Léa",
    commune: "Antibes",
    rendez_vous: "2026-11-10T09:00:00Z",
  };

  it("déplacé : la nouvelle date, l'agenda est à jour", () => {
    const c = notificationContent("secretaire_message", { ...data, type: "deplace" }, ctx);
    expect(c.title).toBe("Rendez-vous déplacé");
    expect(c.subject).toMatch(/^Rendez-vous déplacé au .*avec Léa, Antibes$/);
    expect(c.cta.url).toBe("https://menao.example/pro/secretaire/appels/abc");
  });

  it("annulé : le créneau est libre", () => {
    const c = notificationContent("secretaire_message", { ...data, type: "annule" }, ctx);
    expect(c.title).toBe("Rendez-vous annulé");
    expect(c.paragraphs[1]).toContain("de nouveau libre");
  });
});

it("ni « secrétaire » ni prénom : l'artisan a choisi son assistant (F-459)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Paul" };
  for (const type of ["rendez_vous", "message", "manque", "deplace", "annule", "ligne"]) {
    const c = notificationContent("secretaire_message", { type }, ctx);
    expect([c.subject, c.preview, c.title, ...c.paragraphs].join(" ")).not.toMatch(
      /secrétaire|Manon/i,
    );
  }
});

describe("rappel de l'assistante personnelle (ADR 0590)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Paul" };

  it("les mots de l'artisan, et le chantier concerné quand il y en a un", () => {
    const c = notificationContent(
      "assistante_rappel",
      { texte: "Commander les rails", chantier_id: "abc", titre: "Salle de bain" },
      ctx,
    );
    expect(c.subject).toBe("Rappel : Commander les rails");
    expect(c.paragraphs[1]).toContain("« Salle de bain »");
    expect(c.cta.url).toBe("https://menao.example/pro/chantiers/abc");
    const alone = notificationContent("assistante_rappel", { texte: "Rappeler la mairie" }, ctx);
    expect(alone.quote).toBe("Rappeler la mairie");
    expect(alone.cta.url).toBe("https://menao.example/pro/tableau-de-bord");
  });
});

it("message de l'assistante : ses mots, et la discussion au toucher (F-472)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Paul" };
  const about = (moment: string) =>
    notificationContent("assistante_message", { moment, texte: "Trois visites." }, ctx);
  expect(about("matin").subject).toBe("Votre journée");
  expect(about("soir").subject).toBe("Votre point du soir");
  expect(about("mission").subject).toBe("C'est terminé");
  expect(about("seule").subject).toBe("Je m'en occupe");
  expect(about("depart").cta.url).toBe(
    "https://menao.example/pro/tableau-de-bord?assistante=journal",
  );
  expect(about("matin").quote).toBe("Trois visites.");
  // Elle appelle (F-510) : la notification porte le nom choisi, puis ouvre ce qui est prêt.
  const call = notificationContent(
    "assistante_message",
    { moment: "appel", nom: "alexandre", texte: "Votre point du soir" },
    ctx,
  );
  expect(call.subject).toBe("Baptiste vous appelle");
  expect(call.preview).toBe("Votre point du soir");
  expect(call.cta.url).toBe("https://menao.example/pro/tableau-de-bord?assistante=appel");
  expect(about("appel").subject).toBe("Manon vous appelle");
  expect(about("appel_fini").subject).toBe("C'est prêt");
  expect(about("appel_fini").cta.url).toBe(
    "https://menao.example/pro/tableau-de-bord?assistante=pret",
  );
  const habit = { moment: "habitude", titre: "Relances du vendredi", texte: "2 devis." };
  expect(notificationContent("assistante_message", habit, ctx).subject).toBe(
    "Relances du vendredi",
  );
  const told = notificationContent("assistante_message", { ...habit, texte: "aucun retard" }, ctx);
  expect(told.preview).toBe("Aucun retard");
  expect(about("matin").cta.url).toBe("https://menao.example/pro/tableau-de-bord?assistante=1");
});

it("équipe : la consigne ouvre la journée, le mot laissé ouvre le chantier (F-487)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Lou" };
  const told = notificationContent(
    "assistante_message",
    { moment: "consigne", de: "Karim", nombre: 1, texte: "Demain : Bâcher" },
    ctx,
  );
  expect(told.subject).toBe("Consigne de Karim");
  expect(told.cta.url).toBe("https://menao.example/pro/tableau-de-bord");
  const word = notificationContent(
    "assistante_message",
    { moment: "equipe", chantier_id: "abc", texte: "Lou : « Il manque une bâche »" },
    ctx,
  );
  expect(word.subject).toBe("Un mot de votre équipe");
  expect(word.cta.url).toBe("https://menao.example/pro/chantiers/abc");
});

describe("synthèse du mois de l'agent comptable (ADR 0237)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Paul" };
  const eur = (cents: number) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);

  it("chiffres du mois, à encaisser, lien vers le suivi", () => {
    const c = notificationContent(
      "synthese_mois",
      {
        mois: "2026-10",
        devis_signes: 2,
        devis_signes_cents: 450000,
        encaisse_cents: 123400,
        depenses_cents: 32000,
        factures: 3,
        a_encaisser: 1,
        a_encaisser_cents: 70000,
      },
      ctx,
    );
    expect(c.subject).toBe("Votre mois d'octobre 2026 en bref");
    expect(c.title).toBe("Octobre 2026 en bref");
    expect(c.paragraphs).toContain(`Encaissé : ${eur(123400)}.`);
    expect(c.paragraphs).toContain(`Devis signés : 2, pour ${eur(450000)}.`);
    expect(c.paragraphs).toContain(`À encaisser aujourd'hui : 1 paiement, pour ${eur(70000)}.`);
    expect(c.cta.url).toBe("https://menao.example/pro/argent");
  });

  it("mois sans activité : formulations neutres", () => {
    const c = notificationContent("synthese_mois", { mois: "2026-10" }, ctx);
    expect(c.paragraphs).toContain("Devis signés : aucun.");
    expect(c.paragraphs).toContain("À encaisser aujourd'hui : rien.");
    expect(c.paragraphs).toContain("Factures émises : aucune.");
  });
});

describe("récapitulatifs de l'artisan (ADR 0432)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Paul" };
  const eur = (cents: number) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
  const events = [
    {
      jour: "2026-12-07",
      debut: "2026-12-07T08:00:00+00:00",
      genre: "rdv",
      titre: "Salle de bain",
      ville: "Nice",
      client: "Camille",
    },
    { jour: "2026-12-07", debut: "2026-12-07T13:00:00+00:00", genre: "travaux", titre: "Cuisine" },
    {
      jour: "2026-12-09",
      debut: "2026-12-09T07:30:00+00:00",
      genre: "demarrage",
      titre: "Toiture",
    },
  ];

  it("le soir : la journée du lendemain, ce qui attend, les appels pris", () => {
    const c = notificationContent(
      "recap_demain",
      {
        jour: "2026-12-07",
        evenements: events.slice(0, 2),
        demandes: 2,
        devis: 1,
        a_encaisser: 1,
        a_encaisser_cents: 120000,
        appels: 3,
      },
      ctx,
    );
    expect(c.subject).toBe("Demain : 1 rendez-vous et 1 chantier");
    expect(c.title).toBe("Demain, lundi 7 décembre");
    expect(c.preview).toBe(
      "09h00 · Rendez-vous chez Camille à Nice («\u00a0Salle de bain\u00a0»), puis 1 autre.",
    );
    expect(c.paragraphs).toContain("14h00 · Travaux («\u00a0Cuisine\u00a0»)");
    expect(c.paragraphs).toContain(
      `En attente : 2 demandes sans réponse, 1 devis envoyé sans réponse, 1 paiement à encaisser (${eur(120000)}).`,
    );
    expect(c.paragraphs).toContain("Aujourd'hui, 3 appels ont été pris pour vous.");
    expect(c.cta.url).toBe("https://menao.example/pro/agenda");
  });

  it("le soir : rien en attente, pas de ligne en trop ; données abîmées ignorées", () => {
    const c = notificationContent(
      "recap_demain",
      { jour: "2026-12-07", evenements: [events[0], { genre: "inconnu" }, null, "x"] },
      ctx,
    );
    expect(c.subject).toBe("Demain : 1 rendez-vous");
    expect(c.paragraphs).toHaveLength(2);
    expect(notificationContent("recap_demain", {}, ctx).subject).toBe("Votre journée de demain");
  });

  it("le dimanche : la semaine jour par jour et les jours sans rien de prévu", () => {
    const c = notificationContent(
      "recap_semaine",
      { jour: "2026-12-07", evenements: events, devis: 2 },
      ctx,
    );
    expect(c.subject).toBe("Votre semaine du 7 décembre au 13 décembre");
    expect(c.preview).toBe("Cette semaine : 1 rendez-vous et 2 chantiers.");
    expect(c.paragraphs[1]).toBe(
      "Lundi 7 décembre : 09h00 · Rendez-vous chez Camille à Nice («\u00a0Salle de bain\u00a0») ; 14h00 · Travaux («\u00a0Cuisine\u00a0»).",
    );
    expect(c.paragraphs[2]).toBe(
      "Mercredi 9 décembre : 08h30 · Démarrage des travaux («\u00a0Toiture\u00a0»).",
    );
    expect(c.paragraphs).toContain("Rien de prévu mardi, jeudi et vendredi.");
    expect(c.paragraphs).toContain("En attente : 2 devis envoyés sans réponse.");
  });

  it("le dimanche : semaine vide, seulement ce qui attend", () => {
    const c = notificationContent("recap_semaine", { jour: "2026-12-07", demandes: 1 }, ctx);
    expect(c.paragraphs).toContain("Rien de prévu cette semaine pour l'instant.");
    expect(c.preview).toBe("En attente : 1 demande sans réponse.");
  });

  // F-303 (ADR 0496) : échéances fournisseurs, transmises au patron seul par la base.
  const plain = (value: string) => value.replace(/[\u00a0\u202f]/g, " ");
  const echeances = [
    { fournisseur: "Point P", montant_cents: 128460, echeance: "2026-12-11" },
    { fournisseur: "Kiloutou", montant_cents: 18600, echeance: "2026-11-30" },
  ];

  it("le soir, patron : les échéances font le corps de la notification (maquette du lot 115)", () => {
    const c = notificationContent(
      "recap_demain",
      { jour: "2026-12-07", evenements: events.slice(0, 2), echeances, a_verifier: 2, demandes: 1 },
      ctx,
    );
    expect(c.subject).toBe("Demain : 1 rendez-vous et 1 chantier");
    expect(plain(c.preview)).toBe(
      "À payer cette semaine : Point P, 1 284,60 €, vendredi. En retard : Kiloutou, 186,00 €. 2 pièces à vérifier.",
    );
    const lines = c.paragraphs.map(plain);
    const dues = lines.indexOf(plain(c.preview));
    // Dans l'e-mail : après la journée, avant ce qui attend.
    expect(dues).toBe(3);
    expect(lines[dues + 1]).toBe("En attente : 1 demande sans réponse.");
    expect(c.cta.url).toBe("https://menao.example/pro/agenda");
  });

  it("le soir, chef d'équipe ou rien de dû : le récapitulatif d'avant, à l'identique", () => {
    const data = { jour: "2026-12-07", evenements: events.slice(0, 2), demandes: 1 };
    const before = notificationContent("recap_demain", data, ctx);
    for (const extra of [{ echeances: [] }, { a_verifier: 0 }, { echeances: [], a_verifier: 0 }]) {
      expect(notificationContent("recap_demain", { ...data, ...extra }, ctx)).toEqual(before);
    }
    expect(before.preview).toBe(
      "09h00 · Rendez-vous chez Camille à Nice («\u00a0Salle de bain\u00a0»), puis 1 autre.",
    );
    expect(before.paragraphs.join(" ")).not.toMatch(/À payer|En retard|à vérifier/);
  });

  it("le dimanche, patron : la même phrase, à la suite", () => {
    const c = notificationContent(
      "recap_semaine",
      { jour: "2026-12-07", evenements: events, echeances, devis: 2 },
      ctx,
    );
    expect(plain(c.preview)).toBe(
      "Cette semaine : 1 rendez-vous et 2 chantiers. À payer cette semaine : Point P, 1 284,60 €, vendredi. En retard : Kiloutou, 186,00 €.",
    );
    expect(c.paragraphs.map(plain)).toContain(
      "À payer cette semaine : Point P, 1 284,60 €, vendredi. En retard : Kiloutou, 186,00 €.",
    );
  });
});

describe("relance d'un paiement dû (ADR 0238)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Claire" };
  const eur = (cents: number) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
  const chantierId = "33333333-3333-4333-8333-333333333333";

  it("acompte : au nom de l'artisan, montant, lien vers le chantier du client", () => {
    const c = notificationContent(
      "paiement_relance",
      {
        chantier_id: chantierId,
        titre: "Doublage du salon",
        artisan: "Plâtrerie Paul",
        tranche: "acompte",
        montant: 21000,
      },
      ctx,
    );
    expect(c.subject).toBe("Rappel : l'acompte de votre chantier «\u00a0Doublage du salon\u00a0»");
    expect(c.paragraphs[1]).toBe(
      `Plâtrerie Paul vous rappelle que l'acompte de ${eur(21000)} pour «\u00a0Doublage du salon\u00a0» reste à régler.`,
    );
    expect(c.paragraphs).toContain(
      "Si vous avez déjà réglé, merci de ne pas tenir compte de ce message.",
    );
    expect(c.cta).toEqual({
      label: "Régler l'acompte",
      url: `https://menao.example/mon-espace/chantiers/${chantierId}`,
    });
  });

  it("solde : libellés du solde", () => {
    const c = notificationContent(
      "paiement_relance",
      { chantier_id: chantierId, titre: "Cuisine", artisan: "Plâtrerie Paul", tranche: "solde" },
      ctx,
    );
    expect(c.title).toBe("Solde à régler");
    expect(c.cta.label).toBe("Régler le solde");
  });
});

describe("échéancier réglable (F-146)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Claire" };
  const eur = (cents: number) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
  const chantierId = "55555555-5555-4555-8555-555555555555";
  const data = {
    chantier_id: chantierId,
    titre: "Cuisine",
    artisan: "Plâtrerie Paul",
    montant: 192000,
  };

  it("travaux commencés : paiement prévu au démarrage, lien vers le chantier du client", () => {
    const c = notificationContent("demarrage_du", data, ctx);
    expect(c.subject).toBe("Travaux commencés : paiement prévu au démarrage");
    expect(c.paragraphs[1]).toBe(
      `Plâtrerie Paul a commencé les travaux de «\u00a0Cuisine\u00a0». Comme prévu dans votre devis, ${eur(192000)} sont à régler au démarrage.`,
    );
    expect(c.cta).toEqual({
      label: "Payer maintenant",
      url: `https://menao.example/mon-espace/chantiers/${chantierId}`,
    });
  });

  it("paiement au démarrage reçu : artisan et client", () => {
    const pro = notificationContent(
      "demarrage_paye",
      { ...data, destinataire: "artisan", client: "Camille" },
      ctx,
    );
    expect(pro.subject).toBe("Paiement au démarrage reçu pour «\u00a0Cuisine\u00a0»");
    expect(pro.cta.url).toBe(`https://menao.example/pro/chantiers/${chantierId}`);
    const client = notificationContent("demarrage_paye", { ...data, destinataire: "client" }, ctx);
    expect(client.title).toBe("Paiement reçu");
    expect(client.paragraphs[1]).toContain(eur(192000));
  });

  it("relance de l'acompte d'un avenant : numéro de l'avenant (ADR 0490)", () => {
    const data = {
      chantier_id: chantierId,
      titre: "Doublage du salon",
      artisan: "Plâtrerie Paul",
      tranche: "acompte_avenant",
      montant: 52470,
    };
    const c = notificationContent("paiement_relance", { ...data, avenant: 2 }, ctx);
    expect(c.subject).toBe(
      `Rappel : l'acompte de l'avenant n°\u00a02 de votre chantier ${quoted("Doublage du salon")}`,
    );
    expect(c.title).toBe("Acompte de l'avenant à régler");
    expect(c.paragraphs[1]).toContain(`l'acompte de l'avenant n°\u00a02 de ${eur(52470)}`);
    expect(notificationContent("paiement_relance", data, ctx).subject).toBe(
      `Rappel : l'acompte de l'avenant de votre chantier ${quoted("Doublage du salon")}`,
    );
  });

  it("relance du paiement au démarrage", () => {
    const c = notificationContent("paiement_relance", { ...data, tranche: "demarrage" }, ctx);
    expect(c.title).toBe("Paiement au démarrage à régler");
    expect(c.cta.label).toBe("Régler le paiement");
    expect(c.subject).toBe(
      "Rappel : le paiement prévu au démarrage de votre chantier «\u00a0Cuisine\u00a0»",
    );
  });

  it("devis signé sans acompte : l'artisan fixe la date tout de suite", () => {
    const c = notificationContent(
      "devis_signe",
      { chantier_id: chantierId, titre: "Cuisine", client: "Camille", sans_acompte: true },
      ctx,
    );
    expect(c.cta.label).toBe("Confirmer la date de démarrage");
    expect(c.paragraphs.some((p) => p.includes("ne prévoit pas d'acompte"))).toBe(true);
    const avec = notificationContent(
      "devis_signe",
      { chantier_id: chantierId, titre: "Cuisine", client: "Camille" },
      ctx,
    );
    expect(avec.cta.label).toBe("Voir le chantier");
  });
});

describe("chantier attribué à un membre de l'équipe (ADR 0243)", () => {
  it("nom de l'entreprise, titre du chantier, lien vers le chantier", () => {
    const chantierId = "44444444-4444-4444-8444-444444444444";
    const c = notificationContent(
      "chantier_attribue",
      { chantier_id: chantierId, titre: "Salle de bain", entreprise: "Plomberie Paul" },
      { siteUrl: "https://menao.example", firstName: "Oscar" },
    );
    expect(c.subject).toBe("Chantier attribué : Salle de bain");
    expect(c.paragraphs[1]).toContain("Plomberie Paul vous a attribué le chantier");
    expect(c.cta).toEqual({
      label: "Voir le chantier",
      url: `https://menao.example/pro/chantiers/${chantierId}`,
    });
  });
});

describe("recrutement des conseillers (ADR 0380)", () => {
  const ctx = { siteUrl: "https://menao.fr", firstName: "Julie" };
  const meeting = {
    reunion: "11111111-1111-4111-8111-111111111111",
    debut: "2026-11-26T17:00:00Z",
    duree: 30,
    lien: "https://meet.google.com/abc-defg-hij",
    jeton: "33333333-3333-4333-8333-333333333333",
  };

  it("confirmation : date à l'heure de Paris, lien de visio, lien pour changer", () => {
    const content = notificationContent("recrutement_reunion", meeting, ctx);
    expect(content.subject).toBe("Votre réunion d'information MENAO : jeudi 26 novembre à 18h00");
    expect(content.cta).toEqual({
      label: "Rejoindre la réunion",
      url: "https://meet.google.com/abc-defg-hij",
    });
    expect(content.paragraphs.join(" ")).toContain(
      "https://menao.fr/devenir-conseiller/reunion?t=33333333-3333-4333-8333-333333333333",
    );
  });

  it("rappels : la veille, puis une heure avant", () => {
    expect(
      notificationContent("recrutement_rappel", { ...meeting, moment: "veille" }, ctx).subject,
    ).toBe("Demain à 18h00 : votre réunion d'information MENAO");
    expect(
      notificationContent("recrutement_rappel", { ...meeting, moment: "heure" }, ctx).subject,
    ).toBe("Dans une heure : votre réunion d'information MENAO");
  });

  it("annulation : choisir une autre réunion avec son lien", () => {
    const content = notificationContent("recrutement_annulation", meeting, ctx);
    expect(content.cta.url).toBe(
      "https://menao.fr/devenir-conseiller/reunion?t=33333333-3333-4333-8333-333333333333",
    );
  });

  it("démo : lien seulement avec une clé valide", () => {
    const key = "a".repeat(32);
    expect(notificationContent("recrutement_demo", { cle: key }, ctx).cta.url).toBe(
      `https://menao.fr/commercial/demo/${key}`,
    );
    expect(notificationContent("recrutement_demo", { cle: "../x" }, ctx).cta.url).toBe(
      "https://menao.fr/devenir-conseiller",
    );
  });

  it("pied de page sans compte ni préférences", () => {
    const email = renderNotification("recrutement_reponse", {}, ctx);
    expect(email.text).toContain(RECRUITMENT_EMAIL_FOOTER);
    expect(email.text).not.toContain("compte MENAO");
    expect(email.html).not.toContain("/notifications");
  });
});

describe("e-mail du lundi aux conseillers (ADR 0381)", () => {
  const ctx = { siteUrl: "https://menao.fr", firstName: "Sarah" };
  const data = {
    semaine: "2027-02-08",
    valides: 5,
    objectif: 7,
    nouvel_objectif: 7,
    equipe: 189,
    cible: 500,
    date_cible: "2027-03-31",
  };

  it("donne la semaine passée, l'objectif de la nouvelle et le total de l'équipe", () => {
    const content = notificationContent("conseiller_semaine", data, ctx);
    expect(content.subject).toBe("Votre semaine : 5\u00a0artisans validés");
    expect(content.paragraphs).toEqual([
      "Bonjour Sarah,",
      "Semaine du lundi 8 février : 5\u00a0artisans validés sur 7. Il en manquait 2 pour atteindre l'objectif.",
      "Objectif de cette semaine : 7\u00a0artisans validés.",
      "L'équipe en est à 189 sur 500 d'ici le mercredi 31 mars. Chaque artisan validé compte.",
    ]);
    expect(content.cta.url).toBe("https://menao.fr/commercial/gains");
  });

  it("salue l'objectif atteint, et se passe de ce qui manque", () => {
    const content = notificationContent(
      "conseiller_semaine",
      { semaine: "2027-02-08", valides: 1, objectif: 1 },
      ctx,
    );
    expect(content.subject).toBe("Votre semaine : 1\u00a0artisan validé");
    expect(content.paragraphs).toEqual([
      "Bonjour Sarah,",
      "Semaine du lundi 8 février : 1\u00a0artisan validé sur 1. Objectif atteint : bravo !",
    ]);
  });

  it("garde le pied de page des comptes MENAO", () => {
    expect(renderNotification("conseiller_semaine", data, ctx).text).toContain("compte MENAO");
  });
});

describe("bonne réception d'une candidature (ADR 0382)", () => {
  const ctx = { siteUrl: "https://menao.fr", firstName: "Julie" };
  it("remercie, confirme le CV et annonce l'entretien", () => {
    const content = notificationContent("recrutement_recue", {}, ctx);
    expect(content.subject).toBe("Nous avons bien reçu votre candidature");
    expect(content.paragraphs[0]).toBe("Bonjour Julie,");
    expect(content.paragraphs.join(" ")).toContain("avec votre CV");
    expect(content.cta.url).toBe("https://menao.fr/devenir-conseiller");
  });
  it("garde le pied de page des candidats, sans compte", () => {
    const email = renderNotification("recrutement_recue", {}, ctx);
    expect(email.text).not.toContain("compte MENAO");
  });
});

describe("ticket envoyé par l'équipe (ADR 0495)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Ludovic" };
  const eur = (cents: number) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);

  it("ticket lu : prénom, fournisseur, montant et chantier, comme sur la maquette", () => {
    const c = notificationContent(
      "ticket_envoye",
      {
        prenom: "Karim",
        fournisseur: "Leroy Merlin",
        montant: 9420,
        titre: "Rénovation du séjour",
        chantier_id: "22222222-2222-4222-8222-222222222222",
      },
      ctx,
    );
    expect(c.subject).toBe("Karim a envoyé un ticket");
    expect(c.preview).toBe(`Leroy Merlin, ${eur(9420)}, pour Rénovation du séjour. À vérifier.`);
    expect(c.cta.url).toBe("https://menao.example/pro/depenses");
  });

  it("ticket non lu, prénom inconnu : sans montant, sans casse", () => {
    expect(notificationContent("ticket_envoye", { titre: "Salle de bains" }, ctx)).toMatchObject({
      subject: "Un ticket a été envoyé",
      preview: "Pour Salle de bains. À vérifier.",
    });
    expect(notificationContent("ticket_envoye", {}, ctx).preview).toBe("À vérifier.");
  });
});

describe("factures électroniques reçues (ADR 0503)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Ludovic" };

  it("une facture : le fournisseur et le montant", () => {
    const c = notificationContent(
      "factures_electroniques_recues",
      { nombre: 1, montant: 128460, fournisseurs: ["Négoce Exemple"] },
      ctx,
    );
    expect(c.subject).toBe("Facture électronique de Négoce Exemple");
    expect(c.preview).toMatch(/^1\s284,60\s€ TTC\. À vérifier dans Dépenses\.$/);
    expect(c.cta.url).toBe("https://menao.example/pro/depenses");
  });

  it("plusieurs, avoir ou données inattendues : sans casse", () => {
    expect(
      notificationContent("factures_electroniques_recues", { nombre: 3, montant: 5000 }, ctx),
    ).toMatchObject({
      subject: "3 factures électroniques reçues",
      preview: "À vérifier dans Dépenses.",
    });
    expect(
      notificationContent(
        "factures_electroniques_recues",
        { nombre: 1, montant: -5760, fournisseurs: ["Négoce Exemple"] },
        ctx,
      ).preview,
    ).toBe("À vérifier dans Dépenses.");
    expect(
      notificationContent("factures_electroniques_recues", { fournisseurs: "x" }, ctx).subject,
    ).toBe("1 facture électronique reçue");
  });
});

describe("factures reçues par e-mail (ADR 0497)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Ludovic" };

  it("deux factures lues : comme sur la maquette", () => {
    const c = notificationContent(
      "factures_email_recues",
      { nombre: 2, fournisseurs: ["Point P", "Rexel"], email_id: "x" },
      ctx,
    );
    expect(c.subject).toBe("2 factures reçues par e-mail");
    expect(c.preview).toBe("Point P et Rexel sont lues. À vérifier dans Dépenses.");
    expect(c.cta.url).toBe("https://menao.example/pro/depenses");
  });

  it("une seule facture, puis plus de trois fournisseurs", () => {
    expect(
      notificationContent("factures_email_recues", { nombre: 1, fournisseurs: ["Point P"] }, ctx),
    ).toMatchObject({
      subject: "1 facture reçue par e-mail",
      preview: "Point P est lue. À vérifier dans Dépenses.",
    });
    expect(
      notificationContent(
        "factures_email_recues",
        { nombre: 6, fournisseurs: ["Point P", "Rexel", "Cedeo", "Würth", "Kiloutou"] },
        ctx,
      ).preview,
    ).toBe("Point P, Rexel, Cedeo et 2 autres sont lues. À vérifier dans Dépenses.");
  });

  it("aucun fournisseur lu, données inattendues : sans casse", () => {
    expect(
      notificationContent("factures_email_recues", { nombre: 3, fournisseurs: [] }, ctx).preview,
    ).toBe("À vérifier dans Dépenses.");
    expect(
      notificationContent("factures_email_recues", { fournisseurs: "Point P" }, ctx),
    ).toMatchObject({
      subject: "1 facture reçue par e-mail",
      preview: "À vérifier dans Dépenses.",
    });
  });

  it("pièces refusées : l'explication, raison par raison", () => {
    const c = notificationContent(
      "factures_email_refusees",
      { trop_nombreuses: 3, trop_lourdes: 1, type_refuse: 2, boite_pleine: 1 },
      ctx,
    );
    expect(c.subject).toBe("Des pièces reçues par e-mail n'ont pas été gardées");
    expect(c.paragraphs).toEqual([
      "Bonjour Ludovic,",
      "Un message reçu sur votre adresse de factures contenait des pièces que MENAO n'a pas pu garder :",
      "3 pièces en trop : 20 pièces au plus par message.",
      "1 pièce de plus de 10 Mo.",
      "2 pièces qui ne sont ni un PDF ni une image (JPEG ou PNG).",
      "1 pièce refusée : votre liste « À vérifier » est pleine (300 pièces en attente).",
      "Renvoyez-les en plusieurs messages, ou déposez-les dans Dépenses.",
    ]);
    expect(c.preview).toBe("3 pièces en trop : 20 pièces au plus par message.");
    expect(c.cta.url).toBe("https://menao.example/pro/depenses");
  });

  it("trop de messages en une heure, données vides", () => {
    expect(
      notificationContent("factures_email_refusees", { trop_de_messages: true }, ctx).paragraphs,
    ).toContain("Trop de messages reçus en une heure : un message n'a pas été lu.");
    expect(notificationContent("factures_email_refusees", {}, ctx).paragraphs).toHaveLength(3);
  });
});

describe("brouillon de devis prêt (ADR 0433)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Ludovic" };
  const eur = (cents: number) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);

  it("avant le choix du créneau : lignes, à chiffrer, total HT, lien vers la demande", () => {
    const c = notificationContent(
      "brouillon_devis_pret",
      {
        demande_id: "11111111-1111-4111-8111-111111111111",
        chantier_id: null,
        titre: "Salle de bains",
        client: "Camille",
        lignes: 10,
        a_chiffrer: 2,
        total_ht_centimes: 388050,
      },
      ctx,
    );
    expect(c.subject).toBe("Votre devis est prêt à relire");
    expect(c.preview).toBe(
      `Salle de bains, Camille · 10 lignes · ${eur(388050)} HT · 2 lignes à chiffrer`,
    );
    expect(c.paragraphs).toContain(
      "Rien n'est envoyé à Camille : vous relisez, ajustez, puis envoyez.",
    );
    expect(c.cta).toEqual({
      label: "Relire le brouillon",
      url: "https://menao.example/pro/demandes/11111111-1111-4111-8111-111111111111",
    });
  });

  it("visite fixée : lien vers le chantier ; données absentes sans casse", () => {
    const c = notificationContent(
      "brouillon_devis_pret",
      { chantier_id: "22222222-2222-4222-8222-222222222222", lignes: 1 },
      ctx,
    );
    expect(c.cta.url).toBe(
      "https://menao.example/pro/chantiers/22222222-2222-4222-8222-222222222222",
    );
    expect(notificationContent("brouillon_devis_pret", {}, ctx).cta.url).toBe(
      "https://menao.example/pro/demandes",
    );
  });
});

describe("retenue de garantie (lot 114, ADR 0492)", () => {
  const lien = "d".repeat(64);
  const client = {
    titre: "Hall d'entrée",
    artisan: "LB Plâtrerie",
    lien,
    quote_id: ids.chantier_id,
  };

  it("réclamée au client du carnet : lien et bouton « Payer », réserve possible", () => {
    const c = notificationContent(
      "devis_client",
      { ...client, moment: "retenue", tranche: "retenue", montant: 41250, echeance: "2027-01-03" },
      ctx,
    );
    expect(c.subject).toBe("LB Plâtrerie : retenue de garantie à régler");
    expect(c.paragraphs[1]).toContain("libérable depuis le 3 janvier 2027");
    expect(c.paragraphs[2]).toContain("signalez-la depuis le même lien");
    expect(c.cta).toEqual({ label: "Payer 412,50 €", url: `https://menao.example/devis/${lien}` });
    const relance = notificationContent(
      "devis_client",
      { ...client, moment: "relance_paiement", tranche: "retenue", montant: 41250 },
      ctx,
    );
    expect(relance.subject).toBe("Rappel : retenue de garantie à régler");
    expect(relance.paragraphs[1]).toContain("la retenue de garantie de 412,50 €");
  });

  it("réserve levée et reçu sans facture acquittée", () => {
    const levee = notificationContent("devis_client", { ...client, moment: "reserve_levee" }, ctx);
    expect(levee.subject).toBe("LB Plâtrerie a levé votre réserve");
    expect(levee.cta.url).toBe(`https://menao.example/devis/${lien}`);
    const recu = notificationContent(
      "devis_client",
      { ...client, moment: "recu", tranche: "retenue", montant: 41250 },
      ctx,
    );
    expect(recu.title).toBe("Paiement reçu");
    expect([recu.preview, ...recu.paragraphs].join(" ")).not.toMatch(/facture acquittée/);
    expect(recu.cta).toEqual({
      label: "Voir le chantier",
      url: `https://menao.example/devis/${lien}`,
    });
  });

  it("particulier avec compte : rappel de la retenue, réserve levée", () => {
    const data = { ...ids, titre: "Hall d'entrée", artisan: "LB Plâtrerie", montant: 41250 };
    const relance = notificationContent("paiement_relance", { ...data, tranche: "retenue" }, ctx);
    expect(relance.title).toBe("Retenue de garantie à régler");
    expect(relance.subject).toBe(
      `Retenue de garantie de votre chantier ${quoted("Hall d'entrée")} à régler`,
    );
    expect(relance.cta.url).toBe(`https://menao.example/mon-espace/chantiers/${ids.chantier_id}`);
    const levee = notificationContent("retenue_reserve_levee", data, ctx);
    expect(levee.title).toBe("Réserve levée");
    expect(levee.cta.url).toBe(`https://menao.example/mon-espace/chantiers/${ids.chantier_id}`);
  });

  it("échéance à l'artisan : 30 jours avant puis le jour J ; copie d'équipe sans montant", () => {
    const data = {
      ...ids,
      titre: "Hall d'entrée",
      client: "M. Roux",
      montant: 41250,
      echeance: "2027-01-03",
    };
    const j30 = notificationContent("retenue_echeance", { ...data, moment: "j30" }, ctx);
    expect(j30.subject).toBe("412,50 € à récupérer dans 30 jours");
    expect(j30.preview).toBe("Retenue de garantie de M. Roux, libérable le 3 janvier.");
    expect(j30.cta.url).toBe("https://menao.example/pro/argent");
    const jour = notificationContent("retenue_echeance", { ...data, moment: "jour" }, ctx);
    expect(jour.subject).toBe("Retenue de M. Roux libérable aujourd'hui");
    expect(jour.preview).toBe("Réclamez-la en une touche : il reçoit le lien pour payer.");
    const copie = notificationContent(
      "retenue_echeance",
      { ...data, moment: "j30", montant: undefined },
      ctx,
    );
    expect([copie.subject, copie.preview, ...copie.paragraphs].join(" ")).not.toMatch(/€/);
  });

  it("réserve signalée : texte du client cité, bouton vers Argent", () => {
    const c = notificationContent(
      "retenue_reserve",
      { ...ids, titre: "Hall d'entrée", client: "SCI Les Pins", reserve: "La porte frotte." },
      ctx,
    );
    expect(c.subject).toBe("SCI Les Pins signale une réserve");
    expect(c.quote).toBe("La porte frotte.");
    expect(c.cta.url).toBe("https://menao.example/pro/argent");
  });

  it("récapitulatif du soir : retenues à réclamer", () => {
    const c = notificationContent("recap_demain", { jour: "2026-12-07", retenues: 2 }, ctx);
    expect(c.paragraphs).toContain("En attente : 2 retenues de garantie à réclamer.");
  });
});

describe("« Besoin d'aide ? » dans l'inscription (ADR 0521)", () => {
  const ctx = { siteUrl: "https://menao.example", firstName: "Julie" };
  const meet = "https://meet.google.com/abc-defg-hij";

  it("l'équipe : qui appeler et à quelle étape", () => {
    const c = notificationContent(
      "equipe_aide_demandee",
      { entreprise: "Lenoir Plomberie", etape: "formule", moyen: "telephone" },
      ctx,
    );
    expect(c.subject).toBe("Artisan à appeler");
    expect(c.preview).toBe("Lenoir Plomberie a besoin d'aide à l'étape Formule.");
    expect(c.cta.url).toBe("https://menao.example/admin/appels");
    const visio = notificationContent(
      "equipe_aide_demandee",
      { entreprise: "Lenoir Plomberie", moyen: "visio", heure: "2027-01-06T09:30:00Z" },
      ctx,
    );
    expect(visio.subject).toBe("Visio demandée");
    expect(visio.preview).toBe(
      "Lenoir Plomberie a besoin d'aide dans son inscription. Visio mercredi 6 janvier à 10h30.",
    );
    const rappel = notificationContent(
      "equipe_aide_demandee",
      { nom: "Nadia", ticket_id: "26304630-0000-4000-8000-000000000001" },
      ctx,
    );
    expect(rappel.preview).toBe("Nadia attend un appel.");
  });

  it("le commercial est prévenu, le bureau s'en occupe", () => {
    const c = notificationContent(
      "conseiller_aide",
      { entreprise: "Lenoir Plomberie", etape: "attestations", moyen: "telephone" },
      ctx,
    );
    expect(c.subject).toBe("Un de vos artisans demande de l'aide");
    expect(c.paragraphs.at(-1)).toContain("L'équipe s'en occupe");
    expect(c.cta.url).toBe("https://menao.example/commercial/journee#vos-artisans");
  });

  it("la visio : lien direct dans l'e-mail, page de l'inscription dans l'application", () => {
    const data = { heure: "2027-01-06T09:30:00Z", lien: meet };
    const email = notificationContent("aide_visio", data, ctx);
    expect(email.subject).toBe("Votre visio, mercredi 6 janvier à 10h30");
    expect(email.cta).toEqual({ label: "Rejoindre la visio", url: meet });
    expect(notificationContent("aide_visio", data, { ...ctx, siteUrl: "" }).cta.url).toBe(
      "/pro/onboarding?aide=ouvrir",
    );
    expect(
      notificationContent("aide_visio", { ...data, lien: "https://autre.example/x" }, ctx).cta.url,
    ).toBe("https://menao.example/pro/onboarding?aide=ouvrir");
    expect(notificationContent("aide_visio", { lien: meet, maintenant: true }, ctx).subject).toBe(
      "Votre visio commence",
    );
  });

  it("appel manqué et lien pour reprendre", () => {
    expect(notificationContent("aide_injoignable", { etape: "formule" }, ctx).cta).toEqual({
      label: "Choisir une heure",
      url: "https://menao.example/pro/onboarding?aide=ouvrir",
    });
    const lien = notificationContent("aide_lien", { quoi: "lien", etape: "identite" }, ctx);
    expect(lien.cta.url).toBe("https://menao.example/pro/onboarding/documents?type=identite");
    expect(lien.paragraphs[1]).toContain("à l'étape Pièce d'identité");
    expect(notificationContent("aide_lien", { quoi: "video", etape: "charte" }, ctx).subject).toBe(
      "La vidéo de votre étape",
    );
    expect(notificationContent("aide_lien", { etape: "../x" }, ctx).cta.url).toBe(
      "https://menao.example/pro/onboarding",
    );
  });
});
