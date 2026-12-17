# ADR 0502 — Facture électronique, lot A « socle » (F-311, lot 118)

## Contexte

MENAO part sur SUPER PDP comme plateforme agréée (décision du 17/12/2026). Avant tout
raccordement (lot B, après la signature du contrat), chaque facture MENAO doit contenir ce que la
plateforme demandera et ne plus bouger une fois émise. Le relevé du code (17/12/2026) montrait :

- seulement « assujetti ou non » pour la TVA de l'artisan ; ni régime ni option sur les débits ;
- « Nature de l'opération : prestation de services » écrit d'office sur toutes les factures ;
- pas de « EI », d'immatriculation ni de capital sur les documents ; le numéro de TVA du client
  professionnel connu mais pas imprimé ; SIREN du client pro facultatif ;
- aucune protection en base contre la modification d'une facture émise ;
- un remboursement fait directement dans Stripe (`charge.refunded`) ignoré : pas d'avoir.

La maquette du lot 118 et ses 7 décisions ont été validées par l'utilisateur le 17/12/2026.

## Décision

1. **TVA de l'artisan** : colonnes `regime_tva` (franchise, réel simplifié, réel normal),
   `tva_sur_debits`, `immatriculation`, `capital_social_cents`, `tva_confirmee_le` sur `artisans`,
   écrites seulement par `save_vat_settings` (responsable de l'entreprise). La franchise garde
   `assujetti_tva` d'accord (faux). Régime proposé par `suggestedVatRegime` (@menao/core), demandé
   une fois par un bandeau non bloquant dans Argent (site et appli) ; réglé dans Mon entreprise.
2. **Identité figée** : `app.issuer_snapshot` porte ces informations ; les documents ajoutent
   « EI » au nom d'un entrepreneur individuel (`issuerDisplayName`), l'immatriculation, le capital
   et, sur les factures, « Option pour le paiement de la taxe d'après les débits » si elle est prise
   (jamais en franchise).
3. **Nature de l'opération** figée à l'émission (`invoices.operation_category`, déclencheur
   `invoices_operation_category`, miroir de `operationCategory`) : fournitures seules = livraison de
   biens ; sinon prestation de services. Jamais « mixte » (refusé par SUPER PDP) : la fourniture et
   pose est une prestation de travaux. Les avoirs reprennent la nature de la facture citée.
4. **Facture verrouillée** : déclencheur `invoices_frozen`. Après l'émission, seuls changent le
   règlement (`paid_on`, `payment_*`, et ces clés du document), le remboursement d'un trop-perçu
   (`refund_*`, `stripe_refunds`) et le PDF conservé. Tout le reste est refusé (42501) : une
   correction passe par un avoir. La suppression n'est pas bloquée (effacement d'un compte).
5. **Client professionnel** : SIREN obligatoire (contrainte `clients_pro_siren` non validée sur
   l'existant, schéma `clientFormSchema`), numéro de TVA du client imprimé sur la facture.
6. **Remboursement fait dans Stripe** : `charge.refunded` et `charge.refund.updated` sur le compte
   connecté → `record_stripe_refund` (service seulement) crée un avoir sur la facture du paiement,
   une seule fois par remboursement (`invoices.stripe_refund_id` unique), plafonné au reste de la
   facture, et prévient l'artisan (`avoir_remboursement`). Les remboursements lancés par MENAO
   (métadonnée `menao_invoice_id`, ou déjà dans `stripe_refunds`) sont écartés. Ces avoirs ne
   changent pas le reste à payer du chantier (le prix baisse, mais l'argent est déjà rendu) : ils
   restent hors de `app.quote_balance`, des déductions de la facture de solde et de la base de la
   retenue.
7. **Retenue de garantie payée** : inchangé depuis le lot 114, aucune nouvelle facture ; le paiement
   reste noté dans `payments`.

## Conséquences

- Le PDF des anciennes factures ne change pas (nature « prestation de services » par défaut, pas
  de nouvelles mentions faute d'informations figées).
- Le point d'accès Stripe des comptes connectés doit recevoir `charge.refunded` et
  `charge.refund.updated` (réglage du tableau de bord Stripe).
- Tests : pgTAP `248_facture_electronique_socle`, `@menao/core` (`vat-regime`, `stripe-refund`),
  `@menao/documents` (mentions), `@menao/emails` (notification).

## TODO(legal) — à faire confirmer par l'expert-comptable

- Fourniture et pose classée en « prestation de services » (SUPER PDP refuse les factures mixtes).
- Paiement de la retenue de garantie : simple encaissement, ou facture ?
- Artisan en franchise : déclaration de ses ventes aux particuliers (e-reporting) ?
- MENAO émet les factures au nom de l'artisan : faut-il un mandat de facturation ?
- Formulation des mentions (option sur les débits, immatriculation, capital) et avoir après un
  remboursement.
