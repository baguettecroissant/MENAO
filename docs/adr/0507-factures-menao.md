# 0507 — Factures de MENAO en facture électronique (lot F, F-319)

Date : 19/12/2026 · Statut : accepté (maquette du lot 123, 9 décisions validées)

## Contexte

Menao France facture ses abonnements, recharges et avoirs aux artisans par Stripe Billing. Stripe
fabrique les factures PDF mais ne les transmet pas en facture électronique. Ses clients sont des
entreprises françaises : à partir de la réforme, elle doit les émettre par une plateforme agréée,
et recevoir de même celles de ses fournisseurs. MENAO est déjà relié à SUPER PDP pour les artisans
(lots A à E, ADR 0501 à 0506). Le comptable n'a pas proposé d'autre plateforme ; si c'est le cas
plus tard, l'interrupteur se referme et rien d'autre ne change.

## Décision

- **Stripe reste l'émetteur et la référence.** Le webhook Stripe garde une image figée
  (`menaoInvoiceSnapshot`, `packages/core/src/menao-einvoice.ts`) de chaque `invoice.finalized`,
  `invoice.paid` et `credit_note.created` du compte plateforme, dans `menao_invoices_out`, seulement
  si `factures_menao_actives` est ouvert (fermé par défaut).
- **Compte SUPER PDP de Menao France** : le jeton `client_credentials` de l'application
  (`platformAccessToken`). Une seule ligne `menao_einvoice_account` garde l'entreprise relue et les
  curseurs.
- **La relève `einvoice-sync`** envoie d'abord les factures de MENAO (`syncMenao`) : document EN
  16931 construit par le cœur, PDF de Stripe (hôte `*.stripe.com` seulement), dépôt Factur-X commun
  avec le lot E (`depositFacturX`), statuts relus, « Encaissée » (fr:212) au paiement.
- **Artisan sans adresse dans l'annuaire** : « sans plateforme », il garde le PDF de Stripe
  (`TODO(legal)` : à confirmer avec l'avocate pendant la période transitoire).
- **Factures reçues par Menao France** : rangées dans le bucket privé `menao-einvoices` et
  `menao_invoices_in`, « Prise en charge » renvoyée seule ; refuser reste un geste de l'admin, avec
  un motif (`admin_menao_invoice_refuse`, journalisé).
- **Chez l'artisan relié**, la facture reçue de Menao France (même SIREN) devient une dépense sans
  validation : catégorie nouvelle « abonnements » (Logiciel et abonnements), payée le jour
  d'émission, sans chantier.
- **Admin** : onglet « Factures de MENAO » de la rubrique Abonnements, envoyées / reçues par mois,
  « Renvoyer », « Refuser », export CSV du mois pour le comptable. L'artisan voit ses dernières
  factures sur la page de sa formule.

## Conséquences

- Hors code : abonner l'endpoint Stripe à `invoice.finalized` et `credit_note.created`, puis
  essayer au bac à sable (Burger Queen dans le rôle de Menao France) avant d'ouvrir l'interrupteur.
- Règle 12 inchangée : seules les factures de l'abonnement et des recharges, encaissées par MENAO,
  passent par ce chemin ; rien sur les chantiers.
