# ADR 0583 : options, variantes et tranches chiffrées hors du total (F-414)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Un DPGF demande souvent des prix à part de l'offre de base : option, variante, prestation
supplémentaire éventuelle (PSE), tranche optionnelle. MENAO les ajoutait au total : l'offre affichée
était trop haute, et l'artisan se classait mal face à un concurrent qui les avait séparées.

## Décision

- `packages/core/src/dpgf-options.ts` **repère les options d'après les mots de l'architecte**, dans
  l'intitulé (« VARIANTE : … », « Tranche optionnelle ») ou dans la colonne du numéro (« PSE 1 »). Un
  titre emporte ses postes, jusqu'au prochain titre de même rang.
- Le repérage reste prudent : « PSE 120 mm » est du polystyrène, « variantes non autorisées » n'ouvre
  rien, et si tous les postes devaient être en option, aucun ne l'est.
- **Le choix de l'artisan passe avant le repérage.** Un tiroir « Options et variantes » montre ce qui
  est à part, avec les deux totaux qui bougent en direct ; tout poste peut y entrer ou en sortir.
  `tender_lines.option` garde ce choix ; `null` : MENAO suit le repérage.
- **Un seul calcul partout** (`markOptions`, puis `tenderTotals`) : écran, liste des appels d'offres,
  PDF, Excel, devis, comparaison de deux versions du DPGF et chat.
- Dans le devis MENAO, ces postes deviennent des lignes en option, que le client coche s'il les veut.
- Le contrôle par les plans compare l'offre de base, puis l'offre avec ses options : une variante
  « carrelage à la place du sol PVC » n'est plus annoncée comme une surface comptée deux fois.

## Conséquences

- Une migration (`20270119100000_options_dpgf.sql`) à passer **avant** la fonction `tender-sheet`, qui
  lit la colonne. Le site la lit à part : sans elle, le repérage vaut, et le tiroir n'est pas proposé.
- Le fichier Excel de l'architecte garde ses propres formules de total : MENAO n'y change rien.
- Le mémoire technique décrit l'offre de base seule.
- Les dossiers déjà chiffrés dont le DPGF contient des options voient leur total baisser. C'est la
  correction attendue ; aucun n'existe en production à cette date.
