# ADR 0645 — Un conseiller peut être salarié de MENAO (F-484)

- Statut : accepté (30/12/2026)
- Fonctionnalité : F-484 (complète les ADR 0207, 0394, 0396, 0397 et 0608)

## Contexte

L'espace commercial a été pensé pour des agents commerciaux indépendants : contrat d'agent, RSAC,
attestation Urssaf, RIB, primes par artisan, relevé du 25 et facture. Une partie de l'équipe est
salariée (CDD) : ces pièces ne la concernent pas, et le barème des primes non plus.

## Décision

- Chaque conseiller a un statut, réglé dans l'administration (sa fiche, « Secteur et contact ») :
  **indépendant** (par défaut, rien ne change) ou **salarié**.
- Pour un salarié :
  - **aucune prime n'est créée**, donc aucun relevé, aucune facture et rien à payer dans l'administration ;
  - « Bien démarrer » compte 9 étapes (téléphone, formation, premier prospect), et le badge s'obtient
    avec la formation seule ;
  - l'onglet « Gains » devient « Résultats » : sa semaine, l'objectif commun et le bilan du lundi ;
  - il est toujours prévenu quand un artisan est validé ou s'abonne, sans montant ;
  - sa page et sa carte affichent « Conseiller MENAO » au lieu d'« Agent commercial ».
- Le passage en salarié est refusé tant qu'une prime est en attente ou à payer : elle disparaîtrait de
  son espace. Les primes déjà payées restent visibles dans l'administration.
- La rémunération d'un salarié n'est pas affichée : elle relève de son contrat de travail.
  `TODO(legal)` : si une part variable est décidée, elle passera par la paie, pas par ces relevés.

## Technique

- `commercials.emploi` (`independant` | `salarie`) et `admin_set_commercial_emploi`, journalisée.
- Un seul verrou pour l'argent : `app.create_commercial_bonus`. Les lectures (`commercial_results`,
  `commercial_gains`, `commercial_tour`) ne renvoient pas non plus le barème à un salarié.
- Les règles (étapes, badge) sont dans `packages/core` ; les écrans lisent le statut par
  `EmployeeProvider`, le menu par le compte affiché.
- **La migration passe avant la mise en ligne du site** : l'espace lit la nouvelle colonne.
