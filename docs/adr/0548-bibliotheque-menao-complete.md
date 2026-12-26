# 0548 — Bibliothèque MENAO complète : tous les métiers, sans copie, jusque dans les appels d'offres (F-378)

Date : 26/12/2026 · Complète les ADR 0293 (bibliothèque et marge), 0306-0307 (première bibliothèque MENAO), 0287,
0292 et 0294 (prix d'un DPGF) et 0547 (saisie du devis).

## Contexte

La première bibliothèque MENAO comptait 35 ouvrages pour cinq métiers, copiés d'avance chez l'artisan. Trop peu
pour s'appuyer dessus, et une copie de plusieurs centaines d'ouvrages rendrait sa bibliothèque illisible. Un poste
d'appel d'offres absent de ses devis restait sans prix.

## Décision

**Un catalogue par métier** : 4 305 ouvrages et 3 369 fournitures pour quatorze métiers, plus une part commune à
tous (déplacement, protection, bennes…). Chaque ouvrage a sa famille, un texte pour le client, son unité, sa TVA, son
temps de pose, ses fournitures et leurs quantités, les mots du chantier pour le retrouver. 689 sont marqués
« courants » et proposés d'abord.

**Aucun prix commun** (décision D10 inchangée). Un prix = temps × prix de l'heure de l'artisan + fournitures × son
coefficient. Une fourniture vaut son prix d'achat s'il l'a donné, sinon le milieu des prix publics relevés, avec leur
date. Sans prix de l'heure, aucun prix ne s'affiche.

**Rien n'est copié d'avance.** Le catalogue se consulte et s'ajoute à un devis tel quel. « Adapter cet ouvrage » en
fait une copie modifiable ; la version de l'artisan passe ensuite toujours devant celle de MENAO. Un prix d'achat
donné dans une fiche compte dans tous les ouvrages qui utilisent cette fourniture. L'application déjà publiée
continue de copier, mais seulement les ouvrages courants.

**Présent partout où l'on chiffre** : devis, avenant, facture libre (proposition pendant la frappe et panneau
d'articles), brouillon automatique, dictée, appels d'offres (Excel, PDF, plans) et « Demander à MENAO ». La recherche
porte sur les métiers suivis ; un bouton l'élargit aux autres.

**Appels d'offres : l'entreprise d'abord.** Chaque poste cherche dans l'ordre sa bibliothèque et ses anciens devis,
puis le catalogue MENAO, dans le métier du lot. L'origine est toujours écrite sous le poste, avec l'ouvrage retenu ; le
fichier remis à l'architecte n'en dit rien. La règle est sévère : même unité, même objet, même geste, même
matière, taille voisine. **Un poste laissé « à chiffrer » vaut mieux que le prix d'un autre ouvrage.** Elle s'applique
aussi aux lignes de l'entreprise, que l'ancienne règle rapprochait trop largement (une butée de porte prenait le prix
d'un bloc-porte).

## Technique

- Lecture par `artisan_menao_catalogue(métier)`, un objet par métier (environ 40 Ko compressés), réservée au patron et
  au chef d'équipe d'une entreprise validée. Le catalogue ne se lit plus directement dans les tables.
- `packages/core` : `catalogue.ts` (lecture et prix), `catalogue-search.ts` (recherche sans accents, par mots du
  chantier), `tender-catalogue.ts` (l'ouvrage qui répond à un poste), `tender-prices.ts` (ordre des sources).
- **Le site propose les prix d'un DPGF, plus l'Edge Function.** `tender-sheet` lit seulement le fichier : une fonction
  n'a que deux secondes de calcul, et un DPGF de 871 postes les dépassait.
- Migrations `20270110100000` (catalogue) et `20270110110000` (origine « menao » d'un prix). Tests pgTAP 145, 269, 270.
- **Contenu hors du dépôt**, qui est public : il se charge par un outil gardé avec les données. Les 35 premiers
  ouvrages restent dans les migrations pour les essais automatiques.

## Mise en production, dans cet ordre

1. les deux migrations ; 2. le contenu du catalogue ; 3. le site ; 4. les fonctions `tender-sheet`, `plan-chat`,
`quote-draft` et `quote-from-voice`. Les fonctions avant le site laisseraient les DPGF sans prix.

## Mesures

- Huit listes de postes écrites à la main (868 postes, tous les lots d'un bâtiment) : 85 % reçoivent un prix.
- Base de test : DPGF de 871 postes importé en 12,5 s ; relevé de plan de 31 postes, 24 chiffrés.

## Limites

- Temps de pose, quantités et prix publics sont des repères. Les ouvrages rares (plomb, staff, pierre de taille,
  métallerie sur mesure, coques de piscine…) reposent sur des estimations, à faire relire par des artisans.
- Les prix publics portent une date et ne se mettent pas à jour seuls.
- Dans un DPGF Excel de tous les lots, seuls les métiers suivis par l'entreprise et leurs voisins sont chiffrés.
- Dans l'application, visible à la prochaine version envoyée aux magasins d'applications.
- L'application d'avant F-378 affiche un prix MENAO repris par la dictée sans en dire l'origine : une fois
  `quote-from-voice` redéployée, seule sa mise à jour le précise.
- TODO(legal) de l'ADR 0306 inchangé : prix indicatifs montrés à des artisans concurrents.
