# ADR 0587 : les artisans d'un métier en une seule lecture (F-419)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Les pages métier × ville (F-02), la page des villes et le plan du site demandaient à la base les
artisans visibles commune par commune : 14 métiers × 15 communes, plusieurs fois par construction et
toutes les heures. Relevé du 27/12/2026 : `public_artisans_for_commune` était la première charge de
la base de test (978 663 appels) et de la production (59 798 appels en cinq jours et demi, pour trois
artisans). Une construction posait jusqu'à 870 questions d'un coup. Depuis F-417 (ADR 0586), une
lecture refusée par une base occupée arrête la construction au lieu de publier une page vide : la
construction de la PR 753 a échoué ainsi (délai de la base dépassé cinq fois en une minute).

## Décision

- `public_artisans_for_trade(p_trade_code, p_limit)` rend, pour toutes les communes pilotes, les
  artisans visibles d'un métier. Mêmes règles, mêmes champs et même ordre que la lecture par commune,
  vérifiés ligne à ligne par pgTAP (essai 281) ; plus le métier au féminin. Le métier est filtré
  d'abord et les règles de visibilité ne sont calculées qu'une fois par artisan.
- Le site garde un métier par entrée de cache (`trade-artisans`, une heure) et un petit tableau de
  compteurs par métier et commune (`city-counts`) pour les liens voisins, la page des villes et le
  plan du site.
- Tant que la base n'a pas cette fonction, le site lit commune par commune, cinq à la fois, avec les
  mêmes deux caches. `public_artisans_for_commune` reste donc en place.
- Pendant la construction seulement, `mustRead` refait une lecture jusqu'à quatre fois (0,5, 2, 5
  puis 10 secondes). Pour un visiteur, rien ne change : un seul nouvel essai après 0,3 seconde.

## Conséquences

- Environ 14 lectures au lieu de 870 par construction, à l'écart près des processus qui travaillent
  en même temps. Avec 500 artisans fictifs, un métier entier se lit en 0,14 seconde.
- Les compteurs peuvent retarder d'une heure de plus que les listes : sans effet visible, une page
  annoncée vide reste utile et n'est pas indexée (ADR 0134).
- Une panne de plus de vingt secondes arrête toujours la construction, comme voulu par l'ADR 0586 :
  la version en ligne reste en place.
