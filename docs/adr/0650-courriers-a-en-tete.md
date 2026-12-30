# 0650 — Des courriers à l'en-tête de l'entreprise, écrits par l'assistante

- Date : 2026-12-31
- Statut : acceptée
- Fonctionnalité : F-489 (suite de F-483 à F-488)

## Contexte

Un assureur après un dégât des eaux, un fournisseur qui livre mal, un syndic pour une coupure d'eau :
l'artisan demandait un courrier à l'assistante et recevait un texte à recopier.

## Décision

- L'assistante écrit un vrai courrier (`ecrire_courrier`). MENAO pose l'en-tête, le logo, le lieu, la
  date, l'objet et la signature, avec le modèle et la couleur de ses devis.
- Le même contenu (`letterModel`, `packages/documents`) sert à la page, à l'application et au PDF.
  L'adresse tombe dans la fenêtre d'une enveloppe.
- « Mes courriers » les garde : lire, corriger, ouvrir le PDF, supprimer. On y va depuis « Mes notes »
  et depuis la carte de l'assistante ; aucune rubrique de plus dans le menu.
- Le courrier s'écrit tout de suite et s'annule : rien ne part. L'artisan l'imprime ou l'envoie.

## Garde-fous

- Au patron seul (droit « argent ») : règles RLS et fonctions SQL, essais `307`.
- L'adresse d'un client n'est reprise que si le courrier s'adresse à lui, jamais à un tiers.
- Aucun article de loi, taux ni pénalité que l'artisan n'a pas dicté. `TODO(legal)` : faire relire par
  l'avocate un modèle de mise en demeure avant d'en proposer un tout prêt.
- Ce qu'elle ne sait pas ne s'invente pas : elle écrit sans, et le dit.
