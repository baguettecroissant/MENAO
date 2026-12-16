# ADR 0488 — Avenants dictés au devis signé (F-295, lot 112 F1)

Date : 15/12/2026 · Statut : accepté

## Contexte

Pendant les travaux, le client demande souvent un changement : quelques mètres carrés de faïence
en plus, des plinthes en moins, une prise ajoutée. Aujourd'hui l'artisan refait un devis ou se
contente d'un accord oral, et le solde à la réception ne correspond plus à rien de signé. La
maquette du lot 112 (planches P112Avenant et P112Client) a été validée le 15/12/2026 avec la
dictée multilingue (ADR 0485), que l'avenant réutilise.

Décisions de l'utilisateur, validées avec la maquette :

- avenant ouvert à **toutes les formules** ;
- **signature du client obligatoire pour tout avenant**, même une moins-value seule ;
- montant de l'avenant **ajouté au solde** en F1 ; l'acompte sur avenant viendra en F2 (avec les
  situations, l'avoir et l'export) ;
- **le chef d'équipe prépare** un brouillon (dicté ou saisi), **seul le patron l'envoie**, le fait
  signer sur place, l'annule et voit la marge.

## Décision

- **Principe** : un avenant s'ajoute au devis signé sans jamais le modifier. Lignes « plus »
  (plus-values) et « moins » (moins-values), en quantités et prix toujours positifs ; le sens porte
  le signe. Total du chantier = devis signé + avenants signés. Calculs dans `@menao/core`
  (`amendment.ts` : `amendmentTotals`, `amendmentLinesFromVoice`, `canAmend`) et identiques en base
  (`app.amendment_refresh`), qui fait foi. TVA par taux sur la base signée, arrondie la moitié
  loin de zéro.
- **Base** : tables `quote_amendments` et `quote_amendment_lines`, RLS sans écriture directe ;
  lecture par l'équipe MENAO, le patron, le chef pour ses brouillons, le particulier une fois
  l'avenant envoyé. Fonctions `artisan_save_amendment`, `artisan_delete_amendment`,
  `artisan_send_amendment`, `artisan_cancel_amendment`, `particulier_refuse_amendment`,
  `client_refuse_amendment`, documents `amendment_document`, `client_amendment_document`,
  `client_amendments`. Avenant possible du devis signé jusqu'aux travaux terminés
  (`AMENDMENT_OPEN_STATUSES`, liste sans import dans `amendment-status.ts` pour être lue aussi par
  les Edge Functions). Numéro attribué à l'envoi, sans trou, verrou sur le devis.
- **Journal** : transitions « même statut » `avenant_envoye` et `avenant_signe` dans chacun des
  cinq statuts ouverts (comme `demarrage_paye`), via `transition_chantier`.
- **Signature** : `signature_requests.amendment_id` (un seul document par demande). Trois
  entrées comme le devis : `particulier_start_amendment_signature`,
  `client_start_amendment_signature` (lien du devis signé, qui reste valable ; un nouveau lien est
  envoyé par e-mail avec l'avenant), `artisan_start_onsite_amendment_signature` (patron, code par
  e-mail, annexe de rétractation pour un particulier). Cases `document` et `cgu_prestataire`, plus
  `retractation` sur place pour un particulier. `signature-create` reçoit `amendmentId` (avec
  `token` ou `onsite`), produit le PDF depuis les données figées et ouvre la signature pour
  30 jours ; retour `?avenant=signe` sur la page d'origine (appli : écrans `chantier` et
  `pro-chantier` de `app-return`, état `signature`). `signature-webhook` conserve le PDF signé dans
  `quote-signatures`, dossier du devis (`avenant-<n>-signe.pdf`), puis appelle
  `record_amendment_signature` (idempotent).
- **Documents** : `@menao/documents` (`amendment-data`, `amendment-model`, `amendment-pdf`) :
  « AVENANT N° n », « Au devis n° … signé le … », tableau Plus-value / Moins-value, totaux
  signés, « Le chantier, avant et après », effet sur le planning, « Paiement : ajouté au solde, à
  la réception des travaux », « Les autres lignes et conditions du devis restent inchangées »,
  cadre « Bon pour accord » avec les balises de signature du devis. `generate-pdf` reçoit
  `amendmentId` (et `token` pour le client du carnet) ; brouillon en aperçu, avenant signé : le
  PDF signé conservé.
- **Argent** : `app.quote_balance` ajoute les avenants signés ; `app.contract_vat` fusionne la TVA
  du devis et des avenants par taux. La facture de solde reprend le devis signé, chaque avenant
  (± TTC, lignes figées), le « Total des travaux TTC », puis les déductions habituelles.
- **Dictée** : `quote-from-voice` avec `context: "avenant"` : patron ou chef d'équipe de
  l'entreprise, chantier dans les statuts ouverts, lignes du devis signé envoyées par l'écran ;
  réponse inchangée, convertie par `amendmentLinesFromVoice`.
- **Notifications** : `avenant_recu` (particulier), `avenant_signe` et `avenant_refuse`
  (artisan, partagées avec le chef sans montant) ; e-mail au client du carnet avec le lien.
  `notify` est à redéployer (`packages/emails` modifié).

## Écarts et précisions de la mise en œuvre

- **Deux migrations** : les nouvelles valeurs d'énumération (`chantier_event`,
  `notification_type`) sont dans `20261219080000_types_avenants.sql`, car une valeur ajoutée ne
  s'utilise pas dans la migration qui la crée.
- **Limite de 20** : elle compte les numéros attribués (un avenant annulé garde le sien), pas les
  avenants en cours.
- **Garde sur les moins-values** : à l'envoi et à la signature, une moins-value qui ferait passer
  le solde restant sous 1 centime est refusée (message affichable) ; l'avoir viendra en F2. Une
  facture de solde nulle ou négative n'est jamais émise.
- **Refus et annulation** ne passaient pas par le journal du chantier ; depuis F-305
  (`20261228080000`, `20261228090000`), ils y sont inscrits (`avenant_refuse` avec `par`,
  `avenant_annule`), sans changer l'état, dans tout état qui suit la signature du devis (un
  avenant envoyé peut recevoir sa réponse après la réception). Le refus notifie toujours
  l'artisan, l'annulation abandonne toujours les signatures en attente.
- **Planning** à la signature : jours en plus ajoutés en jours ouvrés (lundi au vendredi) après
  le dernier jour de travaux, aux mêmes heures ; jours en moins retirés parmi les derniers jours à
  venir seulement ; rien si le chantier n'a pas de jours de travaux.
- **Facture de solde** : la date de signature du devis n'est affichée que si la base la fournit
  (`quote_signed_on`, pas encore renseigné : la ligne dit alors « DEVIS-… signé »).

## TODO(legal)

- Délai de rétractation d'un avenant signé hors établissement (existence, point de départ) ;
  l'annexe reprend aujourd'hui le texte du devis en citant l'avenant.
- Mentions obligatoires d'un avenant (référence au devis, ce qui change, nouveau prix, nouveau
  délai) et présentation de la facture de solde après avenants (ventilation de la TVA).
- Travaux commencés avant la signature de l'avenant : l'écran rappelle seulement qu'ils restent à
  ne pas commencer ; aucune mention « reçu avant l'exécution des travaux » sur l'avenant tant
  qu'elle n'est pas confirmée.
