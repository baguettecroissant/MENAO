# ADR 0676 — Reprendre les données d'un autre logiciel (F-519)

Date : 2 janvier 2027. Statut : accepté. Complète les ADR 0552, 0620, 0663 et 0674.

## Contexte

Un artisan qui quitte Obat, Tolteck ou son Excel perdait tout en arrivant : ses clients, ses devis en
cours, ses anciennes factures. Seul l'import des prix existait, en Premium et Ultimate. C'est le premier
frein au changement de logiciel, pour le logiciel seul comme pour les trois formules.

## Décision

1. **Ouvert à toutes les offres** : Logiciel, Base, Premium et Ultimate, même écran, sans option payante.
   Le droit `agents.import_catalogue` passe à vrai pour `base` et `logiciel`.
2. **L'artisan sort lui-même ses fichiers.** MENAO ne se connecte jamais au compte d'un autre logiciel :
   plusieurs éditeurs l'interdisent. Un guide par logiciel dit où cliquer, et un message prêt à copier
   demande le reste à l'éditeur.
3. **Un seul dépôt, MENAO trie** : Excel, CSV, PDF, photos ou ZIP. Les tableaux se reconnaissent par des
   règles (`packages/core`) ; Haiku ne trie que les PDF, les photos et les tableaux non reconnus ; Sonnet
   ne relève les lignes que des devis en cours, peu avant leur relecture.
4. **Aucune page ne se perd.** Dans un grand PDF, les pages qu'aucun document n'occupe sont relues à part ;
   si elles restent sans nom, elles suivent le document qui les précède.
5. **Rien n'entre sans l'artisan.** Chaque devis se relit face à son original ; un chiffre douteux ou un
   total différent bloque jusqu'à sa réponse. En attente : MENAO prépare un brouillon, qu'il enverra
   lui-même. Signé : le chantier s'ouvre, l'original signé est joint, l'acompte déjà reçu est déduit.
6. **Les anciennes factures sont des archives**, dans `archived_invoices`. Jamais des factures MENAO : la
   numérotation, le chiffre d'affaires, la facture électronique et l'export comptable n'y touchent pas.
7. **Une fiche existante se complète, sans jamais être écrasée.** Un prix différent demande une réponse.
8. **Tout s'annule** : ce que la reprise a ajouté est retiré, ce que l'artisan a modifié depuis reste.
9. **Réservé au patron** (droit « money »), fichiers dans un espace privé, aucune donnée personnelle dans
   les journaux. Une reprise laissée en plan s'efface au bout de 90 jours.

## À confirmer

- `TODO(legal)` : présentation, sur la facture finale, d'un acompte facturé par l'ancien logiciel.
- Certains noms de boutons des guides viennent d'aides publiques et se vérifient avec des utilisateurs.

## Conséquences

- L'appli native n'a pas ces écrans : la reprise se fait sur le site.
- Migration `20270308090000_reprise_donnees.sql` et fonction `data-import` à poser avant le site.
