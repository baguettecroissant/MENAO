# ADR 0643 — La marge par chantier suit la formule (F-301)

- Statut : accepté (30/12/2026)
- Fonctionnalité : F-301 (complète l'ADR 0494)

## Contexte

Le comparatif des formules réserve « Marge réelle par chantier » à Premium et Ultimate. L'espace, lui,
l'affichait dans toutes les formules : fiche du chantier, « Marge de mes chantiers » dans Argent, appli et
réponses de l'assistante.

## Décision

- En formule Base, ou sans formule en cours, la marge par chantier n'apparaît plus nulle part.
- **Les dépenses restent dans toutes les formules** : saisie, tickets lus, rattachement au chantier, liste
  « Dépenses du chantier » et liste d'achats de sa fiche.
- La marge du mois (factures − dépenses, dans Argent) et la marge prévue d'un devis ne sont pas la marge
  réelle d'un chantier : elles ne changent pas.
- Rien n'est effacé : en passant à Premium, l'artisan retrouve la marge de tous ses chantiers signés.

## Technique

- Un seul verrou, dans `artisan_chantier_profits` : droit « comptable_avance », le même que le suivi des
  paiements (ADR 0237). Le site, l'appli et l'assistante passent tous par cette fonction.
- Fiche du chantier : les dépenses ne dépendent plus de la ligne de rentabilité. Sur l'appli, « Ajouter une
  dépense » reste sans la carte.
