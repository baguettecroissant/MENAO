# ADR 0576 : toit en pente, ouvertures et échelle retrouvée (F-407)

- Statut : accepté
- Date : 2026-12-27

## Contexte

« Mesurer sur le plan » (ADR 0573) couvrait bien les pièces d'un logement, moins bien le reste. Un toit
paraît plus petit sur un plan qu'en vrai. Une porte se déduisait sur toute la hauteur du mur. La planche
s'ouvrait sur la page de garde quand aucune pièce n'était nommée. L'échelle calée sur une façade était
à refaire pour chaque poste.

## Décision

- Nouvelle façon de mesurer : « Toit en pente ». La surface du plan est multipliée par √(1 + pente²). La
  pente s'écrit en pour cent ou en degrés (`parseSlope`). Elle est proposée pour les tuiles, la
  couverture, les rampants, la sous-toiture ; une toiture-terrasse ou des combles perdus restent à plat.
- Une paroi accepte une surface d'ouvertures, retirée après « longueur × hauteur ».
- `planPagesFor` (`packages/core/src/plan-page-choice.ts`) range les plans du dossier pour un poste, d'après
  le nom lu sur chaque page. Un toit ouvre la toiture, sinon le plan de masse, sinon les façades. Une
  page de garde passe toujours en dernier.
- L'échelle d'une page vient aussi des postes déjà mesurés dessus (`scaleFromLines`) : on la cale une fois.
- Pente et ouvertures s'ajoutent à la mesure enregistrée (`slopeBp`, `openingsCm2`). Aucune migration.

## Conséquences

- Une seule pente par poste : un toit à deux pentes différentes demande deux postes.
- Le plan ouvert dépend du nom des pages : sans nom, l'ordre du dossier est gardé.
