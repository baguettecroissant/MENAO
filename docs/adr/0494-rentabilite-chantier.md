# ADR 0494 — Rentabilité du chantier (F-301, lot 115 B)

Date : 16/12/2026 · Statut : accepté

## Contexte

Les dépenses (F-62, ADR 0186, 0314, 0465) sont déjà rattachées aux chantiers, mais rien ne dit ce
qu'un chantier rapporte : la « Marge du mois » d'Argent (ADR 0443) compare le facturé et les
dépenses du mois, tous chantiers confondus. Le rattachement lui-même repose sur l'artisan : à la
lecture d'une pièce, le chantier proposé est celui du jour ou « À classer ». Maquette validée :
P115Chantier (lot 115).

## Décisions

1. **Marge réelle = devis signé HT (avenants signés compris, plus-values et moins-values) −
   dépenses HT rattachées au chantier.** La main-d'œuvre de l'entreprise n'est pas comptée. Le
   pourcentage est la marge rapportée au devis signé HT, arrondie à l'entier ; marge négative :
   « à perte ».
2. **« Achats prévus au devis »** : coûts saisis dans le devis signé (`quote_line_costs`,
   ADR 0294), coût unitaire × quantité, hors lignes de main d'œuvre et hors options. Affichés
   seulement s'il y en a, avec les achats réels (les dépenses HT du chantier) et l'écart (« X € de
   plus que prévu » / « de moins »).
3. **Le chantier est proposé, jamais rangé tout seul.** `read-expense` relève trois champs
   facultatifs de plus sur la pièce : `reference_chantier`, `client_chantier`, `adresse_livraison`.
   Le rapprochement avec les chantiers de l'artisan est une fonction pure de `packages/core`
   (`proposeExpenseChantier`), sans accents ni majuscules, par mots entiers : nom du client (nom de
   famille, ou tous les mots du nom d'une société) dans la référence ou le nom relevé, ou rue du
   chantier (avec son numéro) dans l'adresse de livraison ; la ville ou le code postal ne font que
   départager. Un seul chantier doit ressortir, sinon rien n'est proposé. Les chantiers clôturés,
   refusés ou annulés sont écartés. Le formulaire (site et appli) montre la carte « Chantier
   proposé » avec ce qui est écrit sur la pièce, « C'est bien ça » / « Changer » ; tant que
   l'artisan ne confirme pas, le chantier du formulaire ne change pas. Sans proposition, rien ne
   change.
4. **Qui voit quoi : le droit « argent ».** Depuis l'ADR 0466 (décision 11), ce droit est celui du
   patron seul : les dépenses et les coûts du devis ne sont lisibles que par lui (RLS). La
   rentabilité suit donc ce droit : patron seul aujourd'hui ; jamais l'ouvrier, le client ni
   l'équipe MENAO. Voir « Points ouverts » pour le chef d'équipe.

## Technique

- `packages/core/src/chantier-profit.ts` : `chantierProfit` (marge, pourcentage, ton, achats
  prévus et écart), `parseChantierProfits`, `chantierProfitList` (« Marge de mes chantiers » :
  chantiers ayant au moins une dépense, devis signé le plus récent d'abord, 6 au plus),
  `profitClientName`. Seuil de marge « faible » : `LOW_MARGIN_PERCENT` = 30 % (couleur seulement).
- `packages/core/src/expense-reading.ts` (toujours autonome) : champs du schéma, `chantierHint`
  dans `ExpenseReading`, `parseExpenseChantierHint`. Une réponse sans ces champs reste valide.
- `packages/core/src/expenses.ts` : `proposeExpenseChantier`, `expenseChantierOption`.
- Base : `public.artisan_chantier_profits(p_chantier_id uuid default null)` (migration
  `20261224090000_rentabilite_chantier`), `security definer`, filtrée sur
  `app.my_owned_artisan_id()` : une ligne par chantier non annulé ayant un devis signé (devis
  signé HT + avenants signés, dépenses HT et leur nombre, achats prévus ou null). Aucune table ni
  colonne nouvelle. Test pgTAP `239_rentabilite_chantier`.
- Site : onglet « Argent » de la fiche du chantier (`?onglet=argent`, droit « argent »), cartes
  « Rentabilité du chantier » et « Dépenses du chantier » (`chantier-profit.tsx`), « Ajouter une
  dépense » vers `/pro/depenses/nouvelle?chantier=` ; « Marge de mes chantiers » dans la vue
  d'ensemble d'Argent ; carte « Chantier proposé » dans le formulaire de dépense. Aucune page
  nouvelle.
- Appli : carte « Rentabilité du chantier » sur la fiche du chantier (sous « Argent du
  chantier »), « Marge de mes chantiers » dans Argent › Aperçu, carte « Chantier proposé » dans le
  formulaire de dépense.
- Rien de ce que l'IA relève sur le chantier n'est enregistré ni journalisé (règle 11) : les trois
  textes servent à la proposition dans le formulaire, puis disparaissent.

## Conséquences

- Edge Function à redéployer après la fusion : `read-expense`.
- Migration à pousser : `20261224090000_rentabilite_chantier`.
- Mode exemples (ADR 0184) : inchangé ; l'onglet « Argent » du chantier, la carte de l'appli et
  « Marge de mes chantiers » n'y apparaissent pas.
- Les achats prévus ne comptent que le devis signé : les lignes d'un avenant n'ont pas de coût
  saisi. Un ouvrage non « détaillé » de la bibliothèque porte un coût qui peut inclure sa main
  d'œuvre : il est compté tel quel dans les achats prévus s'il n'est pas de type « main d'œuvre ».
- La marge ne distingue pas les catégories de dépense : toute dépense rattachée compte (matériaux,
  location, carburant, sous-traitance…).

## Points ouverts

- **Chef d'équipe.** La décision du lot dit « patron et chef d'équipe (droit argent) », mais le
  chef n'a plus ce droit depuis l'ADR 0466 (il ne lit ni devis, ni dépenses, ni coûts). Ce lot ne
  rouvre pas l'argent au chef : à trancher explicitement ; le cas échéant, changer le filtre de
  `artisan_chantier_profits` et le droit côté écrans.
- **« À vérifier ».** La maquette prévoit que les dépenses « À vérifier » (pièces reçues par
  e-mail ou dépôt groupé, autre partie du lot 115) ne comptent pas. Cet état n'existe pas encore :
  quand il arrivera, l'exclure dans `artisan_chantier_profits`.
- Onglet « Devis » de la maquette (Suivi · Devis · Argent · Dossier) : hors de ce lot.
