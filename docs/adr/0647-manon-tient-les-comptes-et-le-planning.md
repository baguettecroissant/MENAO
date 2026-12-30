# 0647 — Manon tient les comptes et le planning

- Date : 2026-12-30
- Statut : acceptée
- Fonctionnalité : F-486 (suite de F-483 et F-485)

## Contexte

L'artisan sait ce qu'il a encaissé, rarement ce qui l'attend. MENAO connaît déjà ses chantiers signés,
ses factures d'achat, ses heures et son agenda : il manquait de quoi en tirer un avis, au bon moment.

## Décision

- **Trésorerie sur 90 jours** dans Argent, et dans la discussion : le jour où ça coince, le point le
  plus bas, ce qui aiderait. Le patron donne le solde de son compte et ses charges ; le reste vient de
  MENAO. Aucune connexion à la banque.
- **Marge pendant le chantier** : une dépense qui fait passer la marge sous le seuil la prévient, avec
  l'avenant à préparer. Une fois par quinzaine et par chantier au plus.
- **Bilan de fin de chantier**, quelques jours après la réception : prévu et réel, et une leçon à
  retenir pour les devis suivants. Sans achat rattaché, pas de bilan.
- **Conseil du mois** : ce qui rapporte par jour travaillé, ce qu'il vaut mieux facturer plus cher.
- **Jours libres** : le lundi, les chantiers signés sans date et les devis en attente qui tiennent dans
  les trois semaines, près d'un chantier déjà prévu quand c'est possible.
- **Achats** : derniers prix payés chez chaque fournisseur, et une commande par fournisseur dans
  « Fournitures à commander ».
- **Tout est calculé dans `packages/core`**, sans appel au modèle : ces constats ne coûtent rien et ne
  peuvent pas être inventés. L'assistante lit les mêmes calculs pour répondre.

## Garde-fous

- Prudent : un paiement attendu compte avec dix jours de retard, un impayé de plus de soixante jours et
  un devis sans réponse ne comptent jamais. Moins de trois chantiers finis : pas de conseil.
- Solde, charges, rentabilité et prix d'achat : le patron seul, en base (RLS et fonctions) comme dans
  les outils de l'assistante. Trésorerie et marges suivent la formule (Premium et Ultimate).
- Un solde ou une charge n'est gardé que si l'artisan vient d'en parler.
- Un constat ne part chez personne : il se lit, puis la suite se fait dans la discussion, avec les
  accords habituels (ADR 0620, 0644).

## Conséquences

- Tables `artisan_cash` et `artisan_cash_costs` ; tâche planifiée `menao-manon-veille`, le matin des
  jours ouvrés.
- Un article se reconnaît d'une facture à l'autre par sa référence ou sa désignation : deux noms
  différents restent deux articles.
