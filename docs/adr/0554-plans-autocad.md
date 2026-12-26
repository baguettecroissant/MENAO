# ADR 0554 : plans AutoCAD (DWG et DXF) lus et mesurés (F-385)

Date : 26/12/2026. Statut : accepté.

## Contexte

La formule Ultimate annonce des plans « PDF ou DWG ». Seuls le PDF et la photo étaient lus. Or un DWG
contient mieux qu'une image : chaque mur y est une ligne, à sa vraie dimension.

## Décision

- **Le dessin est lu dans le navigateur**, dans un programme de fond, dès son dépôt. Le nouveau paquet
  `packages/cad` en tire un PDF vectoriel, une page par vue ou par présentation, à une échelle usuelle.
  Ce PDF suit ensuite le chemin des autres plans : aucune migration, aucun nouveau bucket, et le DWG
  de l'architecte n'est pas envoyé.
- **Les pièces sont mesurées dans le dessin, sans IA.** Les noms de pièces donnent un point ; la zone
  fermée par les murs autour de ce point est remplie sur un quadrillage de 1 cm, puis son contour est
  ramené sur les vraies lignes des murs. Les portes sont fermées à leur seuil, les ouvertures sans
  porte entre deux bouts de murs, et les embrasures sont retirées. L'unité du dessin est déduite des
  tailles, puis vérifiée avec les surfaces écrites.
- **Une mesure douteuse n'est pas donnée** : zone ouverte, surface sans rapport avec celle écrite
  (plus de 15 %), taille impossible pour ce nom de pièce.
- Les mesures voyagent dans une **fiche jointe au PDF** (objet repéré par `/MenaoCad`, JSON).
  `readCadSheet` (`packages/core`) la relit côté serveur, chaque valeur dans ses bornes.
- `tender-sheet` en fait des tracés exacts (`origin: "dwg"`) : ces pages ne sont pas tracées par l'IA.
  Une pièce sans surface écrite prend celle du dessin. Une surface écrite n'est jamais remplacée :
  au-delà de 3 % d'écart avec le dessin, elle devient un point à vérifier et l'artisan tranche.
- Deux pièces du même nom sur une page reçoivent deux tracés différents (`pairTraces`).
- **Les symboles sont comptés dans le dessin.** Une prise, un luminaire, un lavabo ou une porte est un
  bloc posé : sa place et son nombre sont exacts. Le nom du bloc dit souvent ce qu'il est (« PC_16A »,
  « DCL ») ; un nom muet (« E-14 ») prend le type que la lecture de l'image reconnaît à la plupart de
  ses exemplaires, puis il est compté partout. Ce que l'image montre sans bloc reste compté « à
  vérifier ». La légende dessinée à côté du plan n'entre pas dans le compte, et un symbole montré sur
  plusieurs feuilles n'est compté qu'une fois. Quand le dessin nomme ses symboles, la seconde lecture
  des zones agrandies (ADR 0338) n'est pas lancée.

## Dépendances

- `@node-projects/acad-ts` 3.11 (MIT) : seul lecteur DWG libre en JavaScript, sans WebAssembly ni
  licence GPL (LibreDWG) ou payante (ODA). Environ 270 Ko compressés, chargés au premier dessin
  déposé, jamais par le serveur du site.
- `fflate` 0.8 (MIT, 8 Ko) : compression des pages du PDF.

## Conséquences

- Formats lus : DWG depuis AutoCAD R13, et DXF. Vérifiés par les essais : AutoCAD 2000 à 2018, sur des
  dessins fabriqués pour l'occasion. De vrais dossiers d'architecte restent à essayer.
- Un fichier lié absent (XREF) est signalé avec le moyen de l'obtenir.
- Pas mesurés : poteaux isolés (non déduits), niveaux, façades et coupes.
- `tender-sheet` est à redéployer. Avec l'ancienne version, le DWG est lu comme un PDF ordinaire.
