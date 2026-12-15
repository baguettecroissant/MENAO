# ADR 0490 — Argent du chantier, une seule source ; finitions de l'avenant (F-297, lot 112 F2)

Date : 15/12/2026 · Statut : accepté

## Contexte

Après le lot 112 F2 (ADR 0489), les écrans du chantier (site pro, appli pro, espace particulier,
appli du particulier) recalculaient le solde à partir du seul devis : « Devis signé 4 136 € » et
« Solde 70 % · 2 895,20 € » sur un chantier dont deux avenants, une situation et un avoir de
trop-perçu ramènent le reste au solde à 0 €. Restaient aussi : aucune notification quand l'acompte
d'un avenant est payé, une relance sans numéro d'avenant, la carte « À rembourser » réservée aux
formules avec le suivi avancé, un avoir de trop-perçu qui reprenait les coordonnées du compte au
lieu de celles de l'entreprise et qui disait toujours « remboursé » même sans rien à rembourser.

## Décision

1. **Une seule source pour l'argent du chantier** : `public.chantier_money_summary(chantier)`
   (entreprise avec le droit « argent », particulier du chantier, équipe MENAO) et
   `public.client_chantier_money_summary(jeton)` pour le lien sécurisé. La base renvoie le devis
   signé, les avenants signés, le total, l'encaissé (paiements reçus et situations payées), le reste
   au solde (`app.quote_balance`) et les pièces (échéancier, avenants, paiements, factures) ;
   `@menao/core` (`chantierPayments`) en tire les lignes « payé / demandé / à venir ». Chaque écran
   qui affiche un total ou un solde lit cette source.
2. **Écran « Paiements du chantier »** dans l'appli pro (maquette P112F2Acompte) et lignes détaillées
   dans la carte « Argent du chantier » du site dès qu'il y a un avenant ou une situation.
3. **Notification `acompte_avenant_paye`** à l'artisan (copie au chef d'équipe), sans montant comme
   les autres notifications de l'avenant (ADR 0488), par carte ou règlement noté.
4. **Un avoir reprend l'émetteur de la facture qu'il crédite** (coordonnées de l'entreprise figées à
   l'envoi du devis), qu'il soit de trop-perçu ou saisi par l'artisan.
5. **Avoir de trop-perçu** : « remboursé au client par l'entreprise » seulement si la facture créditée
   était payée (`refund_status`), sinon « déduit de ce qui reste dû ».

## Conséquences

- Les relances étant comptées par tranche, la relance d'un acompte d'avenant cite l'avenant le plus
  ancien encore dû.
- Le particulier n'est pas notifié du paiement de l'acompte d'un avenant (il le voit sur sa fiche).
- TODO(legal) : mention de l'avoir de trop-perçu à faire valider par l'expert-comptable (déjà
  signalé dans ADR 0489).
