# ADR 0503 — Facture électronique, lot C « réception » (F-312, lot 119)

## Contexte

Les fournisseurs des artisans (négoces, loueurs, sous-traitants) devront leur envoyer des
factures électroniques par une plateforme agréée. MENAO part sur SUPER PDP (ADR 0502) ; le contrat
attend le compte bancaire de Menao France, donc le raccordement (lot B) viendra après. La maquette
du lot 119 et ses 6 décisions ont été validées par l'utilisateur le 17/12/2026 :

1. les factures reçues arrivent dans « À vérifier », avec les autres pièces ;
2. leurs montants sont verrouillés ;
3. statuts renvoyés d'abord « Reçue » et « Refusée », « Payée » plus tard ;
4. MENAO propose le chantier, l'artisan confirme ;
5. accès limité au patron et au responsable de l'argent, jamais aux ouvriers ;
6. inclus dans toutes les formules (sous réserve de l'avis de l'associé).

Ce lot code tout ce qui ne dépend pas de la plateforme ; il reste fermé (interrupteur) tant que le
lot B n'est pas en ligne.

## Décision

1. **Lecture des fichiers** dans `@menao/core` (`einvoice.ts`, fichier autonome pour Deno) :
   CII (seul ou dans un PDF Factur-X) et UBL (facture ou avoir), lus par un petit lecteur XML sans
   dépendance qui refuse toute DTD (aucune expansion d'entité possible) et borne taille, profondeur
   et nombre d'éléments. Montants lus comme des chaînes décimales et convertis en centimes sans
   flottant (arrondi au plus proche). Euro seulement ; HT + TVA = TTC exigé, sinon refusée.
2. **Registre** `received_einvoices` : plateforme, identifiant chez la plateforme (unique : une
   facture rejouée ne crée rien), format, numéro, fournisseur (nom, SIREN, TVA), facture citée par
   un avoir, total TTC, fichier d'origine, statut (`recue`, `validee`, `refusee`) et statut à
   renvoyer à la plateforme (`status_to_send`, lu par le lot B). Lecture par le patron seul (RLS).
3. **Fichier d'origine** gardé tel quel dans le bucket privé `einvoice-originals` (PDF ou XML),
   lisible par le patron en URL signée, jamais effaçable par lui. La pièce « À vérifier » porte une
   copie lisible (le PDF Factur-X lui-même, ou un PDF rendu depuis le XML seul).
4. **Arrivée** par l'Edge Function `einvoice-receive` (secret partagé, appel serveur seulement ;
   plateforme « test » jusqu'au lot B) puis `add_received_einvoice` (rôle de service) : interrupteur
   `factures_electroniques_actives` (fermé par défaut), doublon, facture adressée à une autre
   entreprise (SIREN de l'acheteur ≠ SIREN de l'artisan), boîte pleine. Si rien n'est créé, les
   fichiers déposés sont retirés. Notification `factures_electroniques_recues` au patron
   (application et push, jamais d'e-mail).
5. **Validation** : `artisan_validate_expense_piece` reprend de force, pour une facture
   électronique, fournisseur, numéro, date, type, montants et lignes de la pièce, quoi qu'envoie le
   formulaire. La dépense a `origin = 'facture_electronique'` ; le déclencheur
   `expenses_einvoice_locked` refuse ensuite toute modification de ces champs d'en-tête. Catégorie,
   chantier, notes et paiement restent libres. Les lignes de la dépense ne sont pas verrouillées en
   base (elles ne changent pas les totaux) ; les écrans les montrent en lecture seule.
6. **Avoir du fournisseur** : `expense_kind = 'avoir'`, dépense **négative** (contraintes
   `expense_pieces_signe` et `expenses_signe` : un avoir a des totaux ≤ 0, tout le reste ≥ 0). Il
   vient en déduction des dépenses du chantier et du mois sans autre règle. Jamais proposé dans le
   formulaire d'une dépense saisie à la main.
7. **Refus** : une facture électronique ne s'écarte pas (`artisan_dismiss_expense_piece` la
   refuse) ; `artisan_refuse_einvoice` demande un motif (prix, déjà payée, pas pour nous, en double,
   autre) et une note facultative, garde la facture au registre marquée refusée, met « Refusée »
   à renvoyer et retire la copie lisible de « À vérifier ».

## Conséquences

- Le lot B (SUPER PDP) n'aura qu'à appeler `einvoice-receive` (ou la même logique) avec la vraie
  plateforme, ajouter `superpdp` aux plateformes acceptées, ouvrir l'interrupteur et renvoyer les
  statuts `status_to_send`.
- « Payée » n'est pas renvoyé dans ce lot (décision 3).
- TODO(legal) : durée et forme de conservation du fichier d'origine (pièce qui fait foi), sort
  d'une facture refusée puis corrigée par le fournisseur, et statuts obligatoires à renvoyer : à
  confirmer avec l'expert-comptable (questions 9 à 12 du document qui lui est destiné).
- TODO(legal) : refus d'une facture reçue par erreur d'une autre entreprise du même SIREN (plusieurs
  établissements) : aujourd'hui seul le SIREN est comparé.
