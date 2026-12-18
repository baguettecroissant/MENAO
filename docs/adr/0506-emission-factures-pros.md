# 0506 — Envoi des factures aux clients professionnels (facture électronique, lot E)

- Statut : accepté (lot 122, F-317)
- Date : 18/12/2026

## Contexte

Les lots A à D (ADR 0502 à 0505) ont relié l'entreprise à la plateforme agréée SUPER PDP, reçu
les factures des fournisseurs et déclaré les ventes aux particuliers. Reste l'émission : toute
facture à un client professionnel (assujetti identifié par un SIREN) doit partir en facture
électronique par la plateforme. Maquette du lot 122 et 9 décisions validées le 18/12/2026.

## Décision

1. **Envoi automatique** de toute facture à un client avec SIREN, dès que l'entreprise est
   reliée (pas d'attente du 1er septembre 2027), à chaque relève (`einvoice-sync`, 15 minutes).
2. **Format** : le JSON EN 16931 est construit par `enInvoiceOf` (`@menao/core`, logique pure et
   testée) depuis le document figé de la facture ; SUPER PDP le convertit en Factur-X avec le PDF
   habituel (`/invoices/convert`), puis la facture est déposée (`/invoices`). Acompte = 386,
   avoir = 381, facture = 380 ; cadre de facturation S/B × 1, 2 (déjà payée), 4 (solde après
   acomptes) ; franchise en base = catégorie E, VATEX-FR-FRANCHISE.
3. **Adresse du client** : annuaire français (schéma 0225) ; au bac à sable, annuaire vide, les
   adresses Peppol d'essai sont utilisées. Client sans adresse : « sans plateforme », PDF comme
   aujourd'hui, et la facture est déclarée avec les ventes aux particuliers (lot D,
   `app.invoice_is_b2c`).
4. **Registre** `einvoice_emissions` (une ligne par facture), lu par le patron et l'équipe
   MENAO ; écritures par la clé de service seulement. Jamais deux dépôts : la tentative est
   comptée avant l'envoi et une facture déjà déposée est retrouvée par son `external_id`.
5. **Statuts** lus par curseur (`invoice_events`) : déposée → reçue → prise en charge →
   approuvée / refusée / litige / suspendue ; « Encaissée » (fr:212) envoyé par MENAO au
   paiement pour les prestations de services au réel (TVA à l'encaissement).
6. **Erreurs** : un refus de contrôle (400, code BR-…) ou une donnée manquante met la facture
   « En correction » ; l'équipe corrige et « Renvoie » depuis l'onglet de suivi
   (`admin_einvoice_retry`). Un refus du client se corrige par l'artisan : « Corriger et
   renvoyer » ouvre l'avoir avec le motif prérempli, puis la nouvelle facture.
7. **SIREN vérifié au registre** dans la fiche client (site et appli) ; un SIREN introuvable
   est signalé sans bloquer.
8. **E-mail au client** : reste envoyé, avec une phrase « copie » quand la facture part en
   facture électronique (`app.invoice_goes_electronic`).
9. **Coût** : payé par MENAO (à valider avec l'associé).

## Conséquences

- Aucune nouvelle dépendance ; règle 12 respectée (aucun argent ne transite par MENAO).
- TODO(legal) : formulation de la copie par e-mail, mentions obligatoires du Factur-X,
  traitement d'un refus après paiement, à confirmer par l'expert-comptable.
- Passage en production : contrat SUPER PDP et bascule de l'environnement (hors code).
