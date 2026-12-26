# ADR 0577 : le chat calcule le toit, les volumes et les fournitures (F-408)

- Statut : accepté
- Date : 2026-12-27

## Contexte

« Demander à MENAO » (ADR 0557) ne donne aucun chiffre qui ne vienne d'un outil. Ses outils parlaient au
plaquiste, au peintre et au carreleur. Un couvreur ne pouvait pas obtenir la surface réelle d'un toit : le
calculateur n'avait ni racine ni cosinus. Terrassier, maçon et façadier n'avaient rien pour une tranchée,
des gravats ou des sacs d'enduit.

## Décision

Trois outils de plus, calculés par `packages/core/src/materials.ts` :

- `toiture` : surface à plat et pente (en % ou en degrés, une seule des deux), surface réelle, chutes, tuiles,
  longueur du rampant. La formule est celle de « Mesurer sur le plan » (ADR 0576).
- `volume` : volume en place, foisonné, poids, nombre de camions.
- `conditionnement` : besoin d'un produit d'après sa consommation, puis sacs, pots ou rouleaux entiers.

`calculer` accepte aussi `racine`, `cos`, `sin`, `tan` (en degrés), `arrondi_sup` et `pi`. Tout autre appel de
fonction reste refusé, et rien n'est évalué comme du code.

Consommation, densité et contenance viennent de l'artisan, du CCTP ou du fabricant. Une hypothèse courante
s'écrit dans « À vérifier ».

Le début de conversation suit le dossier : les questions proposées sont celles de ses métiers (`chatIdeas`),
et le plan s'ouvre sur le premier plan de niveau, pas sur la page de garde (`firstPlanPage`). La visionneuse
affiche le nom lu sur chaque page.

## Conséquences

- Aucune migration. La fonction `plan-chat` est à redéployer.
- La justesse des calculs est vérifiée par les essais ; le choix des outils par le modèle reste à évaluer avec
  de vraies questions.
