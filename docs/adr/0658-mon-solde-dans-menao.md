# 0658 — « Mon solde » : l'argent chez Stripe, vu et géré dans MENAO

- Date : 2026-12-31
- Statut : acceptée ; complète l'ADR 0152 (aperçu du compte) et l'ADR 0215 (formulaires Stripe intégrés)
- Fonctionnalité : F-498

## Contexte

Pour savoir quand l'argent d'un client arrive, l'artisan ouvrait le site de Stripe. MENAO n'affichait que
quelques chiffres, au fond des réglages, sans dire quel client un virement contenait.

## Décision

- **Argent → « Mon solde »** (`/pro/argent/solde`, `/pro-solde` dans l'appli) : payé par les clients,
  disponible, en route vers la banque ; les virements par mois et, pour chacun, les clients, les frais et le
  montant reçu. Réservé au responsable de l'entreprise.
- **Lecture fraîche chez Stripe** par `connect-balance`, sans table de virements : rien à recopier ni à
  rattraper. Les noms viennent de nos paiements (`connect_known_payments`). `connect-overview` reste en
  place pour les versions de l'appli déjà installées.
- **Virer et choisir le rythme passent par notre serveur**, au nom du compte de l'artisan, sans fenêtre
  Stripe. Une clé par demande : un réseau qui coupe ne vire pas deux fois. Le montant est relu avant de
  partir ; s'il a changé, rien ne part.
- **L'IBAN se change seulement chez Stripe**, qui identifie l'artisan : bloc `account_management` sur le
  site, page de Stripe en feuille dans l'appli (ce bloc n'existe pas en natif, et la documentation ne
  promet pas le changement d'IBAN dans celui des virements). MENAO ne voit jamais l'IBAN saisi.
- **Alertes** par `payout-webhook` (signature vérifiée, une seule alerte par virement et par état) : parti
  et arrivé dans l'application et en notification ; refusé, aussi par e-mail et même alertes coupées.
  Point de réception séparé de `stripe-webhook`, avec son secret `STRIPE_PAYOUT_WEBHOOK_SECRET`.
- **Comptes de démonstration** : solde calculé sur leurs paiements d'exemple ; aucune action possible.

## Limites

- Stripe ne dit pas quels paiements contient un virement demandé à la main : la ligne le dit.
- L'argent va toujours du client à l'artisan (ADR 0011) : ni commission, ni passage par MENAO.

## Mise en service

Dans l'ordre : migrations `20270224090000` et `20270224090100` ; fonctions `connect-balance`,
`payout-webhook` et `notify` ; point de réception Connect dans Stripe (`payout.created`, `payout.paid`,
`payout.failed`) et son secret ; puis le site. L'appli suit à sa prochaine version.
