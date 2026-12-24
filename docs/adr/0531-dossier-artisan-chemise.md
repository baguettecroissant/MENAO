# 0531 — Le dossier de l'artisan : une vraie chemise sur l'établi (F-349)

Date : 24/12/2026

## Contexte

Le site public a changé de style (ADR 0525) : l'artisan qui s'inscrit passait d'un coup des décors
de Nice à des écrans gris et blancs, au moment où on lui demande ses documents et sa signature. Le
parcours lui-même (étapes, ordre, pièces demandées, charte, contrat) fonctionne et reste tel quel.

## Décision

- **Une seule image pour tout `/pro/onboarding`** : la chemise cartonnée de l'entreprise, ouverte sur
  l'établi, son nom sur l'onglet (`components/pro/dossier/desk.tsx`). Les étapes sont des feuilles
  posées dessus, l'avancement un mètre ruban, les pièces déposées tiennent par un trombone, les étapes
  faites se cochent au crayon.
- **Plus sobre que le site** : aucun décor animé, aucune scène en 3D. L'artisan remplit un dossier.
- **Aucun texte, prix, champ ni étape ne change.** Le style tient dans des classes neutres (`ob-…`,
  `oc-…`) posées sur les composants existants, avec leurs règles limitées à `.ob-page`
  (`dossier.css`, `charter.css`). Les mêmes composants ouverts depuis « Mon entreprise » ou
  `/pro/charte` gardent l'allure de l'espace pro.
- **La charte qualité est un document à parapher** : une fiche des neuf parties, une feuille par
  partie, une coche au crayon par règle acceptée, un sceau une fois signée. Le texte signé est
  inchangé ; les coches s'écrivent en 0,7 s, sauf si l'appareil demande moins d'animations.
- **Grand écran** : la page est agrandie (`--grow`), pas seulement centrée.
- L'inscription de démonstration des commerciaux (ADR 0522) prend le même habit, sans code propre.
- **Site public, dans le même lot** : boutons et fil d'Ariane des hauts de page agrandis à partir de
  1 920 px ; sur iPhone, le haut de chaque page se fond derrière l'heure (`edges.css`, `followPage`),
  connexion, inscription, recherche et villes comprises ; plus de « : » ni de « ? » seul en début de
  ligne dans les questions, les guides et l'inscription (affichage seulement).

## Conséquences

- Une nouvelle étape du dossier hérite de l'habit dès qu'elle utilise `Card` ou `.shadow-card` ;
  un texte posé directement sur la chemise prend la classe `ob-on` (blanc).
- Une feuille qui contient la barre du bas (`fixed`) ne doit porter ni rotation, ni `filter`, ni
  `clip-path` : la barre se placerait par rapport à elle.
- **Envoi du site sur Cloudflare** : les cartes de débogage dépassaient la limite de 60 Mio ; elles ne
  sont plus envoyées (`upload_source_maps: false` dans `wrangler.jsonc`).
- Les vidéos d'aide montrent encore les anciens écrans ; ils seront refilmés une fois ce style validé.
