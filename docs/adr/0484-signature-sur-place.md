# 0484 — Signature du devis sur place (lot 111 D, F-289)

Date : 16/12/2026 · Statut : accepté

## Contexte
Chez le client, l'artisan veut faire signer le devis tout de suite, sur son propre téléphone, sans
attendre que le client ouvre un lien. C'est un contrat conclu hors établissement : pour un
particulier, information sur le droit de rétractation et formulaire type (C. conso. L221-5,
L221-18, R221-1 et annexe).

## Décision
- **Base** : `artisan_start_onsite_signature(p_quote_id, p_consents, p_email)`, réservée au patron
  (`app.my_owned_artisan_id`). Devis envoyé, chantier `devis_envoye`, validité non dépassée.
  Cases exigées : `document`, `echeancier`, `cgu_prestataire`, plus `retractation` sauf pour un
  client professionnel du carnet, plus `cgu_menao` pour un client venu par MENAO
  (`onsiteSignatureConsents` dans `@menao/core`). Client du carnet sans e-mail : l'adresse est
  demandée et enregistrée. Une demande par lien en attente est abandonnée ; la nouvelle garde
  `consents.par = 'sur_place'` et `hors_etablissement`.
- **Signature** : `signature-create` avec `{ onsite: true, quoteId }` ; même prestataire
  (DocuSeal), code de confirmation **toujours par e-mail** (`verification: "email"`), le SMS
  viendra plus tard. Pour un particulier, le PDF signé porte en annexe l'information et le
  formulaire de rétractation (`@menao/documents/withdrawal-pdf`, textes dans
  `withdrawalModel`). Retour sur la fiche chantier de l'artisan (site `?signature=sur-place`,
  appli écran `pro-chantier` de `app-return`).
- **Après** : `signature-webhook` et `record_quote_signature` inchangés ; le client du carnet
  reçoit l'e-mail « Votre devis signé » (ADR 0480), le particulier MENAO le voit dans son espace.
- **Écrans** : bouton « Faire signer sur place » sur la carte « Prochaine étape » d'un devis
  envoyé (site : tiroir ; appli : écran `pro-signature-sur-place`), droit `money`, jamais sur un
  exemple.

## TODO(legal)
- Textes de l'information et du formulaire, à relire par l'avocate.
- Aucun paiement avant 7 jours (L221-10) : **avertissement seul**, choisi par l'utilisateur le
  14/12/2026 (pas de blocage). Fiche chantier (site et appli), près des boutons de règlement,
  jusqu'au 7e jour inclus après la signature, jour de Paris (`onsitePaymentWaitUntil`, lu sur
  `signature_requests.consents.par = 'sur_place'`). Décompte à faire valider.
- Travaux demandés avant la fin du délai de 14 jours (L221-25) : demande expresse à recueillir.

## Retouches après l'essai complet sur staging (14/12/2026)

- PDF : la voie seule d'un client du carnet est suivie du code postal et de la commune ; quand
  l'annexe de rétractation est jointe, toutes les pages sont renumérotées (« Page 1 / 2 ») et
  l'annexe porte son propre pied (« Annexe au devis n° … »).
- Le document du devis porte l'origine du chantier (`chantier.origin`, migration
  20261217090000) : un devis pour un client du carnet dit « Règlement directement à
  l'entreprise », sans promettre un paiement en ligne par Stripe.
- Pendant les 7 jours, l'étape « Devis signé » ne dit plus que le client « doit payer
  l'acompte ».
- Envoi du devis : l'échéancier à choisir est signalé sous le bouton grisé. Fiche client :
  « Devis signés » / « Chantiers », sans « 0,00 € ». « Pas encore ouvert » n'apparaît plus
  après une signature sur place.
- Fiche chantier du site : deux lectures lancées en parallèle (délai de 7 jours, photos de
  visite) au lieu d'être attendues l'une après l'autre.
