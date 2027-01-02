# ADR 0674 — Le logiciel seul, sans demandes de chantier (F-515)

Date : 2 janvier 2027. Statut : accepté. Complète les ADR 0110, 0290, 0387 et 0662.

## Contexte

Les demandes de particuliers commencent dans les Alpes-Maritimes. Deux artisans repartaient les mains
vides : celui d'un autre département, et celui du 06 qui a déjà trop de travail. Les outils (devis,
factures, dépenses, agenda, Manon) leur servent pourtant autant qu'aux autres.

## Décision

1. **Une formule à part**, 79 € HT par mois, avec 30 jours d'essai sans carte bancaire, et deux options
   au même écran : Manon au téléphone, et les plans et appels d'offres. Elle n'est lue par aucun écran
   des formules : la politique de lecture de `plans` l'écarte, appli déjà installée comprise.
2. **Le dossier reste en brouillon** et `artisans.logiciel` ouvre les outils. Aucune règle des artisans
   validés ne change, la fiche n'est jamais publique, et il peut finir son dossier plus tard sans rien
   perdre : validé et abonné à une formule avec chantiers, il devient un artisan comme les autres.
3. **Deux portes seulement.** L'inscription artisan commence par la commune : dans le 06, la suite est
   inchangée ; ailleurs, le choix est « me prévenir » ou le logiciel. Le conseiller, lui, ne le propose
   qu'après un refus des chantiers, avec son lien `/p/<code>/logiciel`.
4. **Une inscription courte** : commune, entreprise, métiers, compte. Le SIRET est vérifié auprès de
   l'INSEE ; aucun Kbis. La décennale est demandée au premier devis, parce que le devis la porte.
5. **L'espace se simplifie** : ni demandes, ni vitrine, ni grade. « Ma formule » montre l'essai, les
   options et le chemin vers les chantiers.

## Conséquences

- Trois tables nouvelles (`software_options`, `software_access`, `area_alerts`), RLS activée, écriture
  par fonctions seulement (test 320).
- À la fin de l'essai, rien n'est prélevé : l'envoi de nouveaux devis s'arrête, tout reste lisible. Le
  règlement en ligne attend le prix Stripe `menao_logiciel_mensuel` et un contrat court.
- TODO(legal) : contrat du logiciel seul ; durée de conservation des adresses de `area_alerts`.
- Les clients professionnels (SIREN, TVA) sont compris, contrairement à la formule Base : un logiciel de
  bureau qui refuse une entreprise ou un syndic ne sert pas. À confirmer.
- Le prix des options (59 € HT chacune) et la prime du conseiller sur cette formule restent à confirmer.
- Ouvrir un département se fait dans `OPEN_DEPARTEMENTS` (`packages/core/src/software.ts`).
