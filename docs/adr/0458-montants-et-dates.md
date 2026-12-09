# ADR 0458 — Montants et dates justes partout (F-262, lot 1 du test de A à Z)

Date : 09/12/2026 · Statut : accepté

## Contexte

La première passe du test de A à Z (particulier ↔ artisan) a relevé douze écarts de montants et
de dates entre le site, l'application et l'agenda (points 59, 60, 68, 69, 70, 71, 74, 75, 76, 86,
96 et 141 du relevé). Plusieurs étaient bloquants pour la démo filmée : tranche du démarrage absente
de la page de l'acompte, paiement proposé en roupies, solde faux dans l'appli, impossible de
démarrer un chantier le jour même depuis l'appli.

## Décisions

1. **Échéancier complet avant de payer l'acompte** (site et appli) : chaque tranche suivante
   (démarrage, réception) est listée avec son moment ; la date de démarrage montre la durée.
2. **Paiement toujours en euros** : `adaptive_pricing` désactivé dans `deposit-checkout`. Le
   client paie le montant du devis, sans conversion ni frais proposés d'office par Stripe.
3. **« Argent du chantier » de l'appli tranche par tranche** : `remainingTranches` (core) découpe
   le reste à payer d'après l'échéancier enregistré, la dernière tranche prenant le reste exact
   (règle 5). « Acompte payé » seulement quand l'acompte seul est payé, sinon « Déjà payé ».
4. **Total payé de l'accueil du particulier** : `balance_cents` de `particulier_chantiers` est le
   reste à payer (0 une fois le solde réglé). Avec le solde payé, tout le devis compte.
5. **Factures du démarrage nommées à part** : « Facture d'acompte (démarrage) » dans le dossier de
   l'appli, et un lien distinct sur la fiche du chantier de l'artisan.
6. **Solde après réserves** : tant que des réserves restent à lever, l'échéancier du site dit
   « À payer une fois les réserves levées ».
7. **Démarrage : année et durée** dans la pastille du chantier côté client.
8. **Jours du chantier bloqués à la confirmation du démarrage** (`artisan_confirm_start`) : si aucun
   jour de travaux n'est encore posé, la base pose la durée du devis signé en jours ouvrés (lundi →
   vendredi, le jour du démarrage toujours compris, 60 au plus), de l'heure de démarrage à 17 h.
   Une nouvelle date décale ces jours, tant qu'aucun n'est passé. Les jours posés à la main par
   l'artisan ne sont jamais doublés. L'artisan ajuste ensuite dans l'agenda.
9. **Sélecteur de date de l'appli** : sur iPhone, l'état reprend le jour et l'heure montrés à
   l'ouverture (aujourd'hui devient choisissable) ; l'écran « Démarrage » ouvert sans paramètre
   relit le démarrage existant (titre « Modifier », date préremplie).
10. **Envoi au comptable** : « pour <période> » désigne la période que portera le prochain envoi
    (`nextAccountantSendPeriod`), pas la dernière période complète.

## Conséquences

- Une migration (`20261209110000_demarrage_jours_bloques.sql`) et un test pgTAP (206).
- Déploiement staging : `db push` puis `functions deploy deposit-checkout`.
