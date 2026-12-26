# ADR 0581 : l'échelle écrite dans le cartouche d'un plan PDF (F-413)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Mesurer sur un plan demande une échelle. MENAO la tire des cotes tracées, des mesures déjà prises ou
du dessin AutoCAD ; sinon l'artisan la cale lui-même sur une cote. Pourtant « Éch. 1/50 » est écrit
sur presque tous les plans, et une feuille PDF a une taille réelle : les deux suffisent.

## Décision

- Quand une page de PDF n'a pas d'échelle, l'outil de mesure lit le texte de la page dans le
  navigateur et cherche « 1/50 », « 1:100 » ou « 2 cm/m » (`packages/core`,
  `plan-written-scale.ts`).
- L'échelle est **proposée**, jamais appliquée seule : « Utiliser l'échelle 1/50 ». Une fois prise,
  l'écran demande de la contrôler sur une cote connue, car un plan A1 exporté en A3 garde « 1/50 »
  dans son cartouche alors que ce n'est plus vrai.
- MENAO ne propose rien si deux échelles se contredisent sur la page, ou si le cartouche annonce un
  autre format que celui de la feuille. L'échelle précédée du mot « échelle » l'emporte.

## Conséquences

- Aucun appel à l'IA, aucun changement en base.
- Un PDF scanné, sans texte, demande toujours de caler l'échelle sur une cote.
- L'outil de mesure prend toute la largeur sur une tablette : les mesures passent sous le plan.
