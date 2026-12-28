# ADR 0609 : paiement d'un chantier en 2, 3 ou 4 fois, par Alma dans Stripe (F-447)

- Statut : accepté, à mettre en service après validation juridique
- Date : 2026-12-28

## Contexte

La formule Premium annonce le paiement en plusieurs fois « à venir ». Alma existe comme moyen de paiement de Stripe : l'argent va directement sur le compte de l'artisan (règle 12), sans contrat séparé ni nouvel intégrateur. Klarna était activé d'office pour les comptes connectés et proposait déjà un paiement en plusieurs fois que personne n'avait choisi.

## Décision

- Une seule solution : Alma. Klarna est éteint dans la configuration Stripe des comptes connectés et écarté dans chaque page de paiement, même si un réglage Stripe change.
- Deux boutons séparés : « Payer … » (moyens habituels, jamais en plusieurs fois) et « Payer en 2, 3 ou 4 fois » (page Stripe avec Alma seul). Le client choisit chez MENAO, puis voit ses échéances chez Alma avant de valider.
- L'artisan décide : réglage éteint par défaut, dans Mes conditions, car il paie les frais. Les frais de Stripe lui sont montrés sur un exemple de 1 500 €.
- Conditions : formule Premium ou Ultimate (`limites.agents.paiement_fois`), paiements Stripe activés, accord d'Alma (capacité `alma_payments`, suivie par `account.updated` dans `connect_alma_status`), somme de 50 à 5 000 €. Alma refuse les entreprises individuelles : l'artisan le lit dans son réglage.
- Clients particuliers seulement : Alma ne finance pas les professionnels. Un client du carnet noté « professionnel » (SCI, syndic) ne voit pas le bouton.
- Une seule règle en base, `app.chantier_installments_open`, relue par la fonction de paiement au moment de payer. L'écran ne fait que montrer ou cacher le bouton.
- Proposé pour l'acompte, le démarrage, le solde et le lien de paiement. Pas pour la retenue de garantie depuis l'espace du client, ni pour l'acompte d'un avenant.
- Les montants, taux et durées d'un crédit ne sont jamais affichés par MENAO : c'est Alma qui les présente. MENAO affiche seulement la mention légale.

## Conséquences

- Sans la migration ou sans l'accord d'Alma, ni le bouton ni le réglage n'apparaissent : le site et l'application peuvent être publiés avant la mise en service.
- Mise en service, dans l'ordre : migration, fonctions `deposit-checkout`, `link-checkout`, `stripe-webhook` et `connect-onboarding`, puis Alma activé dans Stripe pour les comptes connectés. La carte des formules garde « à venir » jusque-là.
- Les tarifs affichés sont ceux publiés par Stripe le 28/12/2026 : à relire en cas de changement.
- TODO(legal) : le paiement en plusieurs fois est un crédit à la consommation depuis le 20/11/2026. À faire valider : mention et textes, statut de l'artisan et de MENAO, conditions générales de l'artisan.
