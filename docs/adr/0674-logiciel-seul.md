# ADR 0674 — Le logiciel seul, sans demandes de chantier (F-515)

Date : 2 janvier 2027. Statut : accepté. Complète les ADR 0110, 0290, 0387 et 0662.

## Contexte

Les demandes de particuliers commencent dans les Alpes-Maritimes. Deux artisans repartaient les mains
vides : celui d'un autre département, et celui du 06 qui a déjà trop de travail. Les outils (devis,
factures, dépenses, agenda, Manon) leur servent pourtant autant qu'aux autres.

## Décision

1. **Une formule à part**, 79 € HT par mois, sans engagement ni essai, et deux options au même
   écran : Manon au téléphone, et les plans et appels d'offres. Elle n'est lue par aucun écran
   des formules : la politique de lecture de `plans` l'écarte, appli déjà installée comprise.
2. **Le dossier reste en brouillon** et `artisans.logiciel` ouvre les outils. Aucune règle des artisans
   validés ne change, la fiche n'est jamais publique, et il peut finir son dossier plus tard sans rien
   perdre : validé et abonné à une formule avec chantiers, il devient un artisan comme les autres.
3. **Deux portes seulement.** L'inscription artisan commence par la commune : dans le 06, la suite est
   inchangée ; ailleurs, le choix est « me prévenir » ou le logiciel. Le conseiller, lui, ne le propose
   qu'après un refus des chantiers, avec son lien `/p/<code>/logiciel`.
4. **Une inscription courte** : commune, entreprise, métiers, compte. Le SIRET est vérifié auprès de
   l'INSEE ; aucun Kbis. La décennale est demandée au premier devis, parce que le devis la porte.
5. **L'espace se simplifie** : ni demandes, ni vitrine, ni grade. « Ma formule » montre le prélèvement,
   les options, l'arrêt et le chemin vers les chantiers.
6. **Le premier paiement ouvre l'espace**, pas la création du compte : un essai libre attirerait les
   curieux, et des artisans du 06 s'en serviraient au lieu d'une formule. L'abonnement Stripe est
   recopié dans `software_access`, à part de `subscriptions` : ni prime, ni parrainage, ni étape du
   dossier n'en dépendent. Une option ajoutée est payée aussitôt pour les jours qui restent ; arrêtée,
   elle reste ouverte jusqu'à la fin du mois payé. Une formule avec chantiers remplace le logiciel, et
   les jours déjà payés sont déduits.

## Conséquences

- Trois tables nouvelles (`software_options`, `software_access`, `area_alerts`), RLS activée, écriture
  par fonctions seulement (test 320).
- Après un arrêt ou 15 jours d'impayé, l'envoi de nouveaux devis s'arrête, tout reste lisible.
- Prix Stripe `menao_logiciel_mensuel`, `menao_logiciel_manon`, `menao_logiciel_etudes` et portail sans
  changement de formule, créés par `pnpm stripe:setup`.
- TODO(legal) : contrat du logiciel seul ; durée de conservation des adresses de `area_alerts`.
- Les clients professionnels (SIREN, TVA) sont compris, et le deviennent aussi dans Base (F-517).
- Options : Manon au téléphone 59 € HT, Plans et appels d'offres 149 € HT depuis F-518. La prime du
  conseiller sur cette formule reste à confirmer.
- La page `/logiciel` (F-518) fait essayer les outils : dictée par métier, appel de Manon, plan à
  toucher, prix qui se compose. Les options choisies suivent l'artisan jusqu'au paiement par l'onglet
  (`sessionStorage`) ; les montants affichés au paiement viennent toujours de la base.
- Ouvrir un département se fait dans `OPEN_DEPARTEMENTS` (`packages/core/src/software.ts`).
