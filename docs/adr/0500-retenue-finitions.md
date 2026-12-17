# ADR 0500 — Finitions de la retenue de garantie (F-308)

Date : 17/12/2026 · Statut : accepté

## Contexte

La retenue de garantie (ADR 0492, lot 114) fonctionnait : calcul en base, documents, Argent, lien
de paiement, réserve. Plusieurs écrans l'ignoraient pourtant :
- l'envoi du devis et l'aperçu de la situation sur le site ;
- l'espace du particulier dans l'appli, et les listes de factures ;
- les cartes d'argent de l'appli.

Il manquait aussi deux choses :
- un réglage par défaut : l'artisan devait cocher la retenue devis par devis ;
- pour un particulier connecté, un moyen de payer la retenue depuis son espace.

Enfin, « Payer le solde » affichait le reste brut, alors que Stripe débite le solde net de la
retenue depuis le lot 114.

## Décision

1. **Retenue par défaut**, dans « Mes réglages de devis › Mes conditions › Plus d'options », sur le
   site et dans l'appli. Trois choix : Aucune, Retenue (1 à 5 %, proposée à 5) ou Caution bancaire.
   - Les colonnes sont `artisan_pricing_settings.default_retention_mode` et
     `default_retention_percent`, sous la contrainte `artisan_pricing_settings_retenue_defaut` : un
     taux seulement pour une retenue.
   - L'enregistrement est automatique ; le schéma partagé `retentionSchema` est dans
     `@menao/validation`.
   - Le déclencheur `quotes_default_retention` (avant insertion) pose ce réglage sur chaque nouveau
     devis, ni révision ni renouvellement (`supersedes_id`) ; ceux-là reprennent l'option du devis
     d'origine (ADR 0492). Il ne touche pas un devis dont l'option est déjà fixée.
   - L'artisan la change ensuite devis par devis, comme avant.
   - Le devis d'exemple des réglages (`sampleQuoteData`) la montre.
2. **Paiement depuis l'espace du particulier.** `particulier_start_retention` prépare le paiement
   de la même manière que le solde :
   - conditions : le particulier du chantier, un devis signé, une retenue réclamée et sans réserve
     en cours ;
   - montant : `app.retention_unpaid_cents` ; un seul paiement `retenue` en cours.

   `deposit-checkout` accepte `kind: "retenue"` (retour sur le chantier, site ou appli).
   L'enregistrement ne change pas : webhook, `record_payment`, sans nouvelle facture.

   Le bouton s'appelle « Payer la retenue de garantie » et reprend les textes de la page de
   paiement par lien. « Signaler une réserve » arrive aussi dans l'appli.
3. **Le solde affiché est net.** `particulier_chantiers.balance_cents` passe de `app.quote_balance` à
   `app.balance_due_cents`, ce que débite `particulier_start_balance`. La fonction est complétée en
   place, comme au lot 114 (texte attendu vérifié). La page du solde montre la ligne « Retenue de
   garantie · un an après la réception ».
4. **Les écrans affichent la retenue ; les calculs restent dans @menao/core et la base.**
   - Envoi du devis : la tranche de réception nette et la ligne de retenue, ou la mention de la
     caution.
   - Aperçu de la situation : « Retenue de garantie p % » puis « Net à payer », calculés avec
     `retentionWorkTtcCents` et `situationRetentionCents`, comme le déclencheur.
   - Listes de factures : « net à payer · retenue » quand `retention_cents > 0`. Le règlement noté
     propose le net ; un avoir porte toujours sur le TTC.
   - Cartes d'argent de l'appli : la ligne « retenue » et ses états.
   - Nouvelle aide `quoteRetentionFrom` dans `@menao/core` pour lire l'option depuis la base.

## Conséquences

- Tests pgTAP `246_retenue_finitions` : réglage, déclencheur, paiement, droits, réserve, solde net.
  Tests de core, validation, documents et appli complétés.
- À la fusion : migration poussée sur staging, `deposit-checkout` redéployée.
