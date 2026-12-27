# ADR 0585 : facture de situation poste par poste (F-416)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Depuis l'ADR 0483, une facture de situation suit l'avancement de chaque partie du devis : « Cloisons :
de 50 % à 100 % ». C'est rapide, et c'est assez pour un particulier. Mais un devis tiré d'un DPGF
(ADR 0584) compte des dizaines de postes, et l'architecte qui vérifie la situation la relit poste par
poste : marché, avancement, cumul, déjà facturé, cette situation. L'artisan devait refaire ce tableau
à la main dans Excel, à côté de sa facture.

## Décision

- **Au choix, « Par partie » ou « Poste par poste »**, dans le même tiroir. Rien ne change pour qui
  reste par partie. En changeant d'avis, aucune saisie n'est perdue.
- **Un rond à cocher par poste.** Sur un chantier, un poste est presque toujours fini ou pas commencé :
  un toucher suffit. Le pourcentage reste modifiable, « Entrée » passe au poste suivant et n'émet
  jamais la facture. Chaque partie affiche sa moyenne, et le montant à payer reste visible en bas.
- **Une clé par poste dans l'avancement** : `ligne:<rang dans le devis>`, à côté des clés de partie et
  `avenant:<id>`. Le devis signé ne bouge plus, son rang suffit donc à reconnaître un poste. Dès qu'une
  de ces clés existe, la situation et toutes les suivantes du chantier se lisent poste par poste ;
  sans elle, le calcul est exactement celui d'avant.
- **Chaque poste est arrondi au centime avant tout total.** Le tableau tombe juste, ligne à ligne et
  colonne à colonne. L'avancement d'une partie est la moyenne de ses postes pondérée par les montants,
  arrondie à l'entier inférieur : 100 % seulement si tout est fini.
- **Le tableau est joint à la facture**, sur les pages suivantes du même PDF, avec les avenants signés
  (une ligne pour l'ajout, une pour le retrait). Il est figé dans la facture à l'émission, comme le
  reste. Une phrase dit pourquoi son total diffère de la facture quand une remise ou des acomptes sont
  repris au prorata.
- **L'application continue par partie.** Sur un chantier commencé poste par poste, une partie avancée
  d'un bloc fait rattraper ses postes en retard ; aucun ne recule. La base applique la même règle aux
  applications déjà installées, qui n'envoient que des parties.
- Mêmes règles dans `packages/core/src/situation.ts` (aperçu) et dans la base (`app.situation_done`,
  `app.situation_line_percent`), vérifiées sur les mêmes montants. La retenue de garantie suit.
- `situation_by_line()` dit au site que la base est prête : tant que la migration n'est pas installée,
  le choix n'apparaît pas.

## Conséquences

- L'artisan envoie à l'architecte une situation qu'il peut vérifier sans rien demander.
- Un chantier commencé poste par poste ne revient pas à un suivi par partie : le tableau perdrait son
  « déjà facturé ».
- Un poste à 0 € (« compris ») et une option non retenue n'apparaissent pas dans le tableau.
- La présentation d'une situation reste à faire valider par l'expert-comptable (`TODO(legal)`).
