# ADR 0560 : cahier des charges (CCTP) sous chaque poste du DPGF (F-391)

Date : 26/12/2026. Statut : accepté.

## Contexte

Le DPGF dit combien, le CCTP dit quoi : la marque, l'épaisseur, ce que le prix doit comprendre et ce qui
revient à un autre lot. L'artisan chiffre avec le DPGF sous les yeux et découvre le reste sur le
chantier. À prix global, un ragréage « compris au mètre carré » qu'il n'a pas vu est pour lui.

## Décision

- **Le document se lit dans le navigateur, sans IA** : texte d'un PDF avec `pdfjs-dist` (déjà là pour les
  plans), d'un `.docx` avec `fflate`. Le fichier va dans le bucket privé `tender-files`, son texte dans
  `tender_documents` (10 pièces par appel d'offres, 600 pages et 2 millions de caractères par pièce).
- **`packages/core/src/cctp.ts` en fait des articles** (numéro, titre, page, lot), retire en-têtes, pieds
  de page et sommaire, puis rapproche chaque poste du sien : par son numéro si l'ouvrage est le même,
  sinon par ses mots, dans son lot. Retrouvé par ses mots, l'article est donné « à vérifier ».
- **Le texte montré est celui de l'architecte**, jamais un résumé. MENAO met seulement en avant les
  phrases qui changent un prix : ce qui est compris, exclu ou à un autre lot, et le produit demandé.
- **Un ouvrage décrit au CCTP sans poste au DPGF est signalé**, dans les lots de l'artisan seulement.
- **« Demander à MENAO » lit le CCTP** (outil `chercher_cctp`) : le sommaire est joint au dossier, les
  articles se lisent à la demande et se citent avec leur page.
- **Tant que la base n'a pas la table**, l'écran ne propose rien : le site peut être mis en ligne avant
  la migration.

## Nouvelle dépendance du site

`fflate` 0.8.3 (MIT, sans dépendance, 8 Ko pour la partie utile), déjà utilisée par `packages/cad` et
`packages/documents`, chargée seulement au dépôt d'un document Word.

## Conséquences

- Un CCTP scanné n'a pas de texte : MENAO le dit et demande le fichier d'origine.
- L'ancien format `.doc` n'est pas lu.
- Un document Word n'a pas de numéro de page : elles changent d'un ordinateur à l'autre.
- Le rapprochement par mots peut se tromper ou manquer un poste : il aide à lire, il ne garantit pas
  que tout est chiffré.
