# ADR 0483 — Factures de situation (lot 111 C2b, F-288)

Date : 15/12/2026 · Statut : acceptée

## Contexte

Sur les chantiers longs, l'entreprise facture au fil de l'avancement : chaque mois, une
« facture de situation » reprend l'avancement cumulé et facture la différence avec la
précédente. Jusqu'ici MENAO n'avait que l'acompte, le démarrage et le solde. Le lot 111 vise
le niveau d'un logiciel de devis et factures spécialisé (Obat, Tolteck, Batappli, EBP).

## Décision

- **Avancement par partie du devis signé.** L'entreprise indique, pour chaque partie (les
  lignes sans partie forment « Travaux »), un pourcentage entier cumulé : jamais en baisse
  (une erreur se corrige par un avoir), au moins une hausse, jamais 100 % partout (le dernier
  pourcentage va au solde, à la réception). Options exclues.
- **Calcul** (`@menao/core` `situationAmounts` pour l'aperçu, `public.artisan_issue_situation`
  qui fait foi) : par taux de TVA, travaux faits HT ramenés à la base du devis après remise, puis
  diminués de la part des acomptes payés (× (TTC − acomptes) ÷ TTC) ; TVA du cumul arrondie au
  centime ; la situation facture le cumul moins les situations précédentes.
- **Facture** `kind = 'situation'` (valeur ajoutée à l'enum dès le C2a), numérotée FAC-, à
  régler à échéance (30 jours par défaut), réglée par un règlement noté comme une facture
  libre ; PDF « FACTURE DE SITUATION N° x », une ligne par partie avancée et une ligne d'écart
  (remise et acomptes repris).
- **Solde** : `app.quote_balance` et la facture de solde déduisent les situations ; un avoir sur
  une situation réduit la situation, pas le solde. Le solde affiché (site et appli) suit la même
  règle (`balanceDeductionsCents`).
- **« À encaisser »** : les situations impayées y figurent (sans relance automatique, comme les
  factures libres). Encaissé du mois : situations réglées comprises.
- **Formules** : Premium et Ultimate (droit `agents.situations`).
- Site : bouton « Facture de situation » dans l'argent du chantier (planifié, en cours, travaux
  terminés). Appli : même bouton, écran `pro-situation`.

## Conséquences

- Pas de retenue de garantie (5 %) ni de révision de prix dans ce lot.
- TODO(legal) : mentions d'une facture de situation, résorption des acomptes et arrondis à faire
  valider par l'expert-comptable.
