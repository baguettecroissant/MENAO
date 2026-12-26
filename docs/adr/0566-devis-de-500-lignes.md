# ADR 0566 : un devis compte 500 lignes au plus (F-397)

- Statut : accepté
- Date : 2026-12-26

## Contexte

Un devis était limité à 200 lignes (ADR 0018). Un DPGF en compte jusqu'à 1 000 : celui d'une entreprise
qui répond sur plusieurs lots se coupait en passant en devis (ADR 0289).

## Décision

La limite passe à 500 lignes, dans la base (lignes, coûts, modèles), les schémas partagés et le code. Les
deux fonctions SQL sont reprises de leur version en service, seule la limite change.

## Conséquences

- Fabriquer le PDF d'un devis de 500 lignes prend moins de 0,2 s de calcul (mesuré), loin de la limite
  de 2 s des fonctions.
- Au-delà de 500 postes, l'artisan est prévenu des lignes laissées de côté, comme avant. Le DPGF chiffré,
  lui, se rend toujours en entier, en Excel et en PDF.
- La migration précède le site : sinon la base refuserait un devis de plus de 200 lignes.
