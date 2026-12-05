# ADR 0431 — Offre de lancement et formules tranchées

Date : 3 décembre 2026 · Fonctionnalité : F-233 · Complète les ADR 0200, 0290, 0363 et 0393

## Contexte

Demande du 3 décembre 2026 : afficher d'anciens prix barrés (offre de lancement), trancher entre
les trois formules, pousser l'artisan vers la formule du dessus, et connaître le coût de chaque
formule. Maquette du lot 93 validée (« ok pour les 4 ») : montants barrés, essai en Premium par
défaut, fonctions Premium vraiment réservées, nombre de lectures de plans en Ultimate.

## Décision

- **Prix de référence barré** : `plans.prix_reference_ht_centimes` (500 € pour Premium, 1 500 € pour Ultimate ; vide pour
  Base, dont le prix de référence est 150 € : rien n'y est barré, correction du 4 décembre 2026),
  toujours supérieur au prix en vigueur (contrainte). À l'année, le prix ramené au mois est
  comparé au même prix de référence mensuel.
- **Offre de lancement** : réglage `platform_settings.offre_lancement` (`active`, `places` = 500).
  `launch_offer()` (lisible par tous, des nombres seulement) renvoie les places restantes : une
  place par abonnement en cours, essai compris. Sans offre (coupée ou épuisée), rien n'est barré
  et le bandeau disparaît. Calculs dans `packages/core/src/launch-offer.ts`.
- **Cartes tranchées** : `plans.points` (début en gras, suite, ou fonction non comprise). Chaque
  carte dit « L'essentiel », « Tout Base, plus », « Tout Premium, plus », avec les métiers et les
  comptes sous les demandes. Les points ne citent que des fonctions livrées, sauf le paiement en plusieurs fois du client (voir plus bas). Les accroches en
  place et le libellé « Meilleur rapport qualité-prix » ne changent pas (retour du 20/11/2026).
- **Paiement au démarrage** (échéancier en plusieurs tranches) : ouvert à toutes les formules.
  C'est un réglage de l'artisan, pas un avantage de formule (décision du 4 décembre 2026) : le
  droit `echeancier` et le verrou des écrans, posés la veille, sont retirés
  (`20261204110000_echeancier_pour_tous.sql`).
- **Carte Premium** (4 décembre 2026) : d'abord le devis généré par l'IA et la bibliothèque de
  prix fournisseurs (catalogue importé, prix tenus à jour), puis Manon, les rappels SMS, le suivi
  des paiements et le **paiement en plusieurs fois pour le client de l'artisan**. Ce dernier est
  annoncé (carte et comparatif, Premium et Ultimate) mais pas encore construit : piste Alma par
  Stripe Connect, de 50 à 5 000 €, l'artisan payé en une fois, sans commission pour MENAO.
  `TODO(legal)` avant l'ouverture des paiements.
- **Carte Ultimate** (4 décembre 2026) : une seule promesse, des plans au devis. L'artisan dépose
  les plans de l'architecte (PDF), MENAO relève les quantités (ADR 0291), les chiffre avec ses prix
  et il en fait son devis (ADR 0289). Les appels d'offres (DPGF de l'architecte rempli et rendu
  dans son fichier) sont une ligne à part. Le DWG n'est pas lu : il n'est pas annoncé.
- **Carte Base** (4 décembre 2026) : « Le client paie en ligne, directement sur votre compte :
  vous êtes payé plus vite ».
- **Lectures de plans** : 10 par mois et par entreprise (30 le 3 décembre, ramené à 10 le 4 ; un supplément payant viendra plus tard) (`platform_settings.plan_lectures_mois`),
  comptées dans `tender_plan_readings`. La limite est vérifiée avant la lecture ; seule une
  lecture réussie est comptée.
- **Essai en Premium par défaut** : déjà le cas (la formule recommandée est cochée à l'étape
  « formule »). S'y ajoute le **bilan de l'essai** sur l'accueil du patron, dans les 15 derniers
  jours : appels pris par Manon, devis préparés avec elle, impayés relancés
  (`my_trial_summary()`), seulement s'il y a un chiffre à montrer.

## Ce qui n'est pas fait

- Trois lignes du comparatif annoncées en Premium n'existent pas dans le produit : brouillon de
  devis prêt dès la demande, marge réelle par chantier, demande d'avis Google (ADR 0200 les
  listait « à construire »). Rien à verrouiller : elles ne figurent pas sur les nouvelles cartes.
  À construire ou à retirer du comparatif avant l'ouverture des paiements. Le brouillon de devis
  est construit depuis (ADR 0433).
- Le bandeau « appels manqués » de la maquette : en formule Base, MENAO ne voit pas les appels
  de l'artisan. Aucun chiffre réel à montrer.
- La limite de demandes par mois reste un avertissement (ADR 0290).

## Points juridiques

`TODO(legal)` : annonce d'une réduction de prix (prix de référence réellement pratiqué, durée de
l'offre, tarif « garanti tant que vous restez abonné »), à faire valider par l'avocat avant
l'ouverture des paiements. 500 € et 1 500 € ont été affichés du 27 octobre au 27 novembre 2026 ;
Base n'a pas de prix barré : 190 € n'a jamais été son prix (retiré le 4 décembre 2026). Les CGV ne sont pas modifiées par ce lot.

## Conséquences

- Retirer un prix barré : vider `prix_reference_ht_centimes`. Couper l'offre : `active` à faux.
- Les défauts de tranche au démarrage remis à 0 % en Base le 3 décembre ne sont pas rétablis : l'artisan les règle de nouveau.
- Les prix restent en dur dans la FAQ, les CGV et les guides des commerciaux (inchangés).

## Plafonds de demandes et minutes de voix (04/12/2026)

Décision de l'utilisateur :

- demandes reçues par mois : Base jusqu'à 5 (au lieu de 10), Premium jusqu'à 15 (au lieu de 25),
  Ultimate sans plafond. Le plafond reste un maximum, jamais une promesse (ADR 0290) ;
- minutes de voix incluses par mois (Manon) : Premium 200 (au lieu de 300), Ultimate 500 (au lieu
  de 1 000). Les recharges restent en vente pour aller au-delà.

Migration `20261204130000_plafonds_demandes_minutes.sql` : `plans.limites`, comparatif
(`plan_features`) et points des cartes.

## Pas de compteur de places (04/12/2026)

Décision de l'utilisateur : jamais de barre ni de compteur des places restantes. Le bandeau dit
seulement « Tarif réservé aux 500 premiers artisans, garanti tant que vous restez abonné ».
`launch_offer()` compte toujours les places, pour clore l'offre à la 500e, sans que le nombre soit
affiché.

## Cartes Premium et Ultimate réécrites (04/12/2026)

Accroches « Recommandé pour… » ; bibliothèque de prix (« vos devis générés directement avec les prix
fournisseurs tenus à jour ») ; Manon « répond au téléphone quand vous n'êtes pas disponible et
organise vos rendez-vous » ; plans de l'architecte (PDF ou DWG) en option sur Premium ; rappels
d'Ultimate explicites. Annoncés « à venir » car non construits : plans hors Ultimate, paiement en
plusieurs fois. À construire avant l'ouverture des paiements : lecture du DWG (annoncé sur
Ultimate à la demande de l'utilisateur), rappels par appel.

## Sans « Devis pré-générés » (04/12/2026)

La ligne Ultimate « Devis pré-générés selon vos paramètres » est retirée du comparatif : pour un
artisan, c'est le brouillon de devis prêt dès la demande, à construire avec les réglages de
l'entreprise. Les résumés `plans.avantages` (assistant des pages Pro) sont remis d'accord avec
les cartes et ne citent plus de fonction non construite.

## Sans « Demande d'avis Google » (04/12/2026)

La ligne « Demande d'avis Google après la réception » est retirée du comparatif à la demande de
l'utilisateur. Les avis restent ceux de MENAO (« Fiche publique et avis vérifiés ») ; le relevé des
avis Google par l'équipe pour le score (ADR 0155) n'est pas concerné.

Retirée en même temps : la ligne Ultimate « Plusieurs équipes sur un planning unifié », non
construite (une entreprise n'a qu'une équipe). « Planning partagé entre vos comptes » reste : il
existe (comptes d'équipe, ADR 0241 ; vue « Équipe » de l'agenda, ADR 0403).
