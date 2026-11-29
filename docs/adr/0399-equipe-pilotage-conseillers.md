# ADR 0399 — Équipe et pilotage des conseillers

- Statut : accepté (lot 7 du plan de l'espace commercial du 28/11/2026, maquette lot 88 validée
  le 29/11/2026 : « Validé, code-le », délais proposés compris)
- Fonctionnalité : F-199. Fait aussi le lot 2 de l'ADR 0385 (artisans venus des pubs confiés aux
  conseillers, prime « venu de nos publicités »).

## Décision

- **Contacts chauds** (`commercial_hot_contacts`, rafraîchis toutes les 15 minutes) :
  - inscription commencée sans conseiller, pas finie depuis 24 h (60 jours au plus) ;
  - artisan venu de nos publicités (code de suivi Meta ou Google), dès son arrivée ;
  - demande « Être rappelé » des pages Pro (ticket `rappel_pro`, 14 jours).
  Le conseiller dont la zone couvre le code postal est prévenu (`conseiller_contact`) et le contact
  lui est réservé 48 h, puis il est ouvert à tous. « Je m'en occupe » le donne au premier : il voit
  le prénom, le numéro et ce qui manque, avec un message prêt ; l'artisan lui est rattaché
  (`commercial_attributions.via` = `contact` ou `pub`). Sans suite au bout de 7 jours, ou rendu, il
  revient à l'équipe (le rattachement saute s'il n'a rien rapporté). Terminé quand l'artisan est
  validé, rattaché ailleurs, ou que la demande est traitée.
- **Prime d'un artisan venu de la pub** : à la validation, le montant « venu de nos publicités »
  (`prime_validation_pub_centimes`, 50 € décidé le 22/11) à la place de celui de validation ; puis la
  prime d'abonnement habituelle. Montant nul : la prime attend (règle 15).
- **Annonces MENAO** : écrites dans le back-office, en tête d'« Aujourd'hui » jusqu'à « Lu », gardées
  dans « Annonces » ; une annonce importante part aussi en notification (`conseiller_annonce`).
- **Défis d'équipe** : un objectif commun d'artisans validés sur une période, la part de chacun par
  ordre alphabétique ; ni quota, ni classement, ni effet sur les primes ou le contrat.
- **Pilotage** (`/admin/commerciaux/pilotage`) : entonnoir de l'équipe et par conseiller (prospects
  suivis, visites = comptes rendus, inscrits, validés, abonnés payants), sur le mois, le trimestre
  ou depuis le début ; encadré « À regarder ».
- **Carte des zones** (`/admin/commerciaux/carte`) : par commune du 06, part des artisans du fichier
  suivis ou visités depuis 30 jours ; les plus grandes zones vides, à confier (le code postal
  rejoint la zone du conseiller).
- RLS : contacts chauds lisibles directement par les admins seulement (les conseillers passent par
  les fonctions, coordonnées montrées à celui qui prend le contact) ; annonces et défis lisibles par
  les conseillers actifs. Tests pgTAP 188.

## Conséquences

- Mise en service : `db push` (tâche `menao-contacts-chauds`), `functions deploy notify`.
- TODO(legal) : partage avec le conseiller du secteur des coordonnées d'un artisan pas encore
  rattaché (phrase ajoutée à la politique de confidentialité) ; récompense d'un défi offerte à des
  agents indépendants.
- Les formulaires de rappel de Meta (prospects restés chez Meta) ne sont pas importés : seuls les
  artisans venus par nos liens de suivi et les demandes faites sur MENAO arrivent.
