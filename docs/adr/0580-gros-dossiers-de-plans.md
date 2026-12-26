# ADR 0580 : les gros dossiers de plans sont allégés dans le navigateur (F-411)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Un plan de plus de 15 Mo, ou des plans de plus de 20 Mo ensemble, étaient refusés : « Déposez
seulement les plans de niveaux ». Or un architecte envoie souvent un seul PDF de plusieurs dizaines
de mégaoctets, avec la notice, les façades et tous les niveaux. L'artisan devait trouver seul
comment le découper.

Même sous ces limites, préparer 20 Mo de plans demande 278 Mo de mémoire (mesuré sur un Mac), alors
que le serveur en permet 256.

## Décision

- Un PDF est ouvert dès son dépôt, dans le navigateur. Au-delà de 8 pages, l'écran dit combien il en
  a et propose « Choisir les pages » (vignettes à toucher).
- Au-delà de 24 pages, MENAO laisse de côté d'office les pages de texte : format A4 au plus, et plus
  de 1 800 caractères. L'écran le dit, l'artisan peut les remettre. 100 pages au plus par PDF.
- Si les PDF dépassent 12 Mo ensemble, ou si des pages sont laissées de côté, le navigateur réécrit
  les fichiers concernés : une image par page, aussi nette que son poids le permet (4 000 points de
  large au mieux, 1 400 au pire), et le texte d'origine posé dessus, invisible, à sa place exacte.
  La lecture retrouve les cotes et les noms de pièces.
- Un PDF jusqu'à 200 Mo est donc accepté. Il ne quitte jamais l'ordinateur : seule la version allégée
  part dans le dossier de l'entreprise.
- Un dessin AutoCAD converti n'est jamais réécrit : ses mesures exactes sont dans le fichier.
- Le dossier de l'architecte arrive souvent en ZIP : MENAO l'ouvre dans le navigateur (300 Mo au
  plus) et trie d'après les noms. La zone des plans prend les plans, et préfère un DWG au PDF du même
  nom ; la zone du DPGF prend le DPGF, ou demande lequel s'il y en a plusieurs. Les autres plans et
  images restent proposés sous « Voir les autres fichiers », avec « Ajouter ». Les noms accentués des
  ZIP faits sous Windows sont relus.

Le calcul (quels fichiers, quel poids par page, quelles pages) est dans `packages/core`
(`plan-weight.ts`), le tri d'un ZIP aussi (`plan-archive.ts`), l'écriture du PDF dans `packages/cad` (`image-pdf.ts`, sans bibliothèque), le
rendu dans `apps/web/src/lib/upload/plan-pdf.ts`.

## Conséquences

- Les numéros de page affichés sont ceux du fichier allégé, celui que l'artisan rouvre dans MENAO.
- Le plan rouvert dans MENAO est une image : on y zoome moins loin que dans l'original.
- Un PDF abîmé ou protégé par un mot de passe est signalé dès son dépôt.
- Le tri d'un ZIP se fait sur les noms : un plan au nom trompeur (« Annexe 3.pdf ») se rajoute à la
  main.
- Aucun changement en base ni dans la fonction de lecture, aucune dépendance nouvelle (`fflate` est
  déjà dans le site).
