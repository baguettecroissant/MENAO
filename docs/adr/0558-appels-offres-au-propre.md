# ADR 0558 : un seul tableau de DPGF, lisible au téléphone (F-389)

Date : 26/12/2026. Statut : accepté. Complète les ADR 0287, 0292, 0556 et 0557.

## Contexte

Un appel d'offres avait gagné beaucoup de fonctions en peu de temps, et ses écrans en portaient la trace :
deux tableaux différents pour le même DPGF, selon qu'il venait de l'architecte ou des plans ; au
téléphone, un tableau qui défile de côté, où la désignation disparaît quand on saisit un prix ; les mêmes
nombres écrits à deux ou trois endroits ; « Suivi » et « Supprimer » au bas de chaque étape.

## Décision

- **Un seul éditeur** (`tender-editor.tsx`) pour un DPGF reçu et un DPGF fait depuis des plans. Le second
  ajoute l'origine de chaque quantité et la case « J'ai vérifié les quantités ».
- **Au téléphone, un poste est une fiche** : désignation, puis quantité, prix et total alignés. Rien ne
  défile de côté. Même règle pour les ouvrages et les revêtements.
- **Un nombre ne s'écrit qu'une fois.** Le bandeau garde l'avancement et le total ; les écarts n'y
  viennent que s'il y en a. Une mesure à zéro ne s'affiche pas.
- **Ce qui sert rarement est rangé** : suivi, nom, date et suppression dans « Modifier » ; le calcul d'une
  quantité et l'ouvrage repris sur une ligne qui s'ouvre ; les explications, le passage en devis et les
  écarts au-delà des trois plus chers repliés.
- **Un prix de l'artisan n'a pas d'étiquette** : seuls un prix proposé et un poste à chiffrer en ont une.

## Conséquences

- `plan-dpgf-editor.tsx` disparaît.
- Recréer un DPGF garde les prix et les quantités corrigées (ADR 0557) : l'avertissement qui annonçait
  leur perte est corrigé.
