# ADR 0466 — Décisions après le test de A à Z (F-270, lot 9)

Date : 10/12/2026 · Statut : accepté

## Contexte

Le test de A à Z a laissé treize questions ouvertes, tranchées le 09/12/2026. Ce lot applique
celles qui changent le produit et vérifie les autres.

## Décisions

1. **Adresse de la demande.** À la création d'un projet sans adresse saisie, `analyze-need` reprend
   le logement du particulier (« Mon logement » : celui de la commune citée, sinon le principal ou
   l'unique), géocodé ; le champ reste modifiable dans le parcours. Rien n'est copié en silence vers
   le rendez-vous.
2. **TVA des anciens devis à 0 %.** Comportement du lot 4 conservé (taux de l'entreprise) ; le
   `TODO(legal)` existait déjà.
3. **Prix sans source datée (climatisation, fournitures MENAO).** Aucun prix inventé : le lot 4
   n'en avait ajouté aucun.
4. **Métiers au féminin.** Réglage de l'artisan (`artisans.metier_feminin`, faux par défaut), posé
   par `set_artisan_trade_display` (titulaire de la fiche seulement) depuis « Vos métiers » (site
   et appli). Table des intitulés dans `packages/core` (`tradeTitle`, 15 métiers ; un intitulé sans
   forme propre reste tel quel). Appliqué à la fiche publique (en-tête, données structurées), à la
   carte de visite et aux résultats (recherche et pages métier × ville) ; les résultats lisent le
   réglage par `artisans_feminine_trades` (artisans validés seulement, 200 au plus).
5. **Propreté du chantier.** Détail affiché de l'avis, hors note globale : déjà le cas
   (`reviewScore`, `app.review_score`).
6. **Visite à venir après l'envoi du devis.** `transition_chantier` ne ferme plus que les visites
   passées : une visite encore à venir reste dans l'agenda (rattrapage des visites fermées à tort
   par le lot 8a). L'artisan l'annule lui-même (`artisan_cancel_visit`, patron ou chef, depuis la
   fiche du chantier) ; le client est prévenu (notification `rdv_annule`, e-mail).
7. **Photos de la visite.** Table `visit_photos` (RLS : parties du chantier, équipe qui voit le
   chantier, équipe MENAO), fichiers dans `chantier-photos/<chantier>/visite/` (URL signées),
   enregistrées par `process-upload` (`visit_photo`) via `record_visit_photo` (service_role, du
   rendez-vous jusqu'à l'acompte, 30 au plus). Visibles du particulier dans son suivi.
8. **Photos des réserves.** Visibles de l'artisan dès la fin des travaux, avant la signature du PV
   (site et appli).
9. **Attestation décennale.** Consultable par le particulier dès le devis (écran du devis, site et
   appli) ; `TODO(legal)` sur l'intitulé exact.
10. **Métier principal.** `artisans.metier_principal` (un des métiers de l'artisan, le premier par
    défaut) : en tête de la fiche (`artisan_profile_json`) et de la carte de visite.
11. **Argent au patron seul.** Le chef d'équipe ne voit plus devis, factures, paiements, dépenses,
    bibliothèque d'ouvrages ni appels d'offres : `money` retiré de `CHEF_PERMISSIONS`, politiques
    RLS et fonctions passées de `app.my_manager_artisan_id()` à `app.my_owned_artisan_id()`,
    montants retirés des événements et des copies de notifications de l'équipe, récapitulatifs
    sans « à encaisser » pour un chef ; `read-expense` et la dictée de devis réservées au patron.
    L'ADR 0241 est amendé d'autant.
12. **Centre de notifications de l'appli.** Aligné sur le site : lecture choisie (ouvrir une
    notification ou déplier un groupe, « Tout marquer comme lu »), regroupement même type et même
    page (`collapseSameLink`), actualités de MENAO dans les préférences d'e-mail.
13. **Export comptable.** Libellé « Paiement en ligne (Stripe) » conservé : déjà le cas.

## Conséquences

- Migrations `20261211100000_types_decisions_test_a_a_z` (valeur d'enum) puis
  `20261211100100_decisions_test_a_a_z` ; tests pgTAP `211_decisions_test_a_a_z`, 130 et 209
  ajustés.
- Fonctions à déployer : `analyze-need`, `process-upload`, `read-expense`, `voice-session`,
  `notify` (e-mail `rdv_annule`).
- Le budget annoncé d'une demande reste visible du chef (ce n'est pas un montant de devis).
