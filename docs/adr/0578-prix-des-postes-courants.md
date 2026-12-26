# ADR 0578 : prix proposés pour les tournures courantes d'un DPGF (F-409)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Un DPGF Excel de trois feuilles, importé dans le navigateur, revient bien : lots, postes, prix écrits
dans la bonne feuille, récapitulatif de l'architecte recalculé. Mais trois postes très courants
restaient sans prix. Mesuré sur 110 postes écrits comme dans un vrai DPGF : 89 chiffrés, 21 vides, et
quelques prix d'un autre ouvrage (une chape simple chiffrée avec son isolant, un mur chiffré comme
un pignon, l'alimentation électrique d'un chauffe-eau chiffrée au gaz).

## Décision

- `tender-catalogue.ts` lit d'autres tournures : « sol souple », « gravois », « cloisons légères »,
  « menuiseries extérieures », « distribution multicouche », « mono-split », « échafaudage de
  pied », « ballon thermodynamique », « soffite », « GNT 0/31,5 », « béton BA 30 x 40 », une
  plus-value dite à la fin, le format d'un bloc (« 20 x 20 x 50 »).
- Une dépose restée sans prix se cherche chez tous les métiers : le lot « Démolition - gros œuvre »
  dépose aussi la moquette, les portes et les lavabos.
- Un ouvrage plus cher que le poste n'est plus pris sans que le poste le dise : sur isolant,
  partiel, garage double, passage de camions, mixte. « Aspect bois » n'est pas du bois. Un enduit en
  trois couches n'est pas un monocouche, un coffrage vertical n'est pas horizontal, et la longrine
  d'un portail ne chiffre pas une longrine.
- « Rebouchages et raccords » au forfait reste à chiffrer : seul l'artisan sait combien il y en a.

La règle de l'ADR 0548 ne change pas : un poste vide vaut mieux que le prix d'un autre ouvrage.

## Conséquences

- Les 110 postes : 105 chiffrés. Une seconde liste de 109 postes, écrite après le réglage : 99. Les
  dix listes précédentes gardent leurs prix ou en gagnent.
- Dix-huit ouvrages manquaient vraiment à la bibliothèque (béton armé au mètre cube, profilés d'acier
  au kilo, groupes extérieurs multi-split, huisserie métallique, baie de brassage…). Ils y sont
  ajoutés à part : les données de la bibliothèque ne sont pas dans le dépôt.
- `tender-sheet` et `plan-chat` partagent ces règles : à redéployer avec le site.
- La liste des tournures s'allongera avec les vrais dossiers. Une dépose sans réponse peut lire le
  catalogue des quatorze métiers : c'est le cas le plus lourd, mesuré à moins d'une demi-seconde.
