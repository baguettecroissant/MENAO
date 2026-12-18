# ADR 0505 — Facture électronique, lot D « déclarer les ventes aux particuliers » (F-315, lot 121)

## Contexte

À partir du 1er septembre 2027, les PME doivent transmettre au fisc leurs ventes aux particuliers
et, pour les prestations de services, leurs encaissements (« e-reporting »). La plupart des ventes
des artisans MENAO sont faites à des particuliers. Le raccordement à SUPER PDP (ADR 0504) donne
l'accès nécessaire : SUPER PDP reçoit les ventes (`POST /v1.beta/b2c_transactions`) et les
encaissements (`POST /v1.beta/b2c_payments`), les regroupe et les déclare au fisc selon le
calendrier du régime de TVA de l'entreprise (`PATCH /v1.beta/companies`).

La maquette du lot 121 et ses 8 décisions ont été validées le 18/12/2026 :

1. MENAO déclare automatiquement les ventes aux particuliers faites dans MENAO, une fois
   l'entreprise reliée et le choix fait ;
2. une seule question au responsable, « Qui déclare vos ventes aux particuliers ? MENAO ou mon
   comptable / un autre logiciel », modifiable ; si c'est un autre, MENAO n'envoie rien ;
3. rien n'est envoyé avant le 1er septembre 2027 ; les données sont prêtes ;
4. les encaissements sont déclarés aussi : Stripe tout seul, les autres quand l'artisan note le
   règlement ;
5. prestation de services (TPS1) par défaut, livraison de biens (TLB1) pour une facture de
   fournitures seules ;
6. les refus du fisc sont corrigés par l'équipe MENAO, l'artisan voit « En correction » ;
7. une mention discrète sous chaque facture, pas de nouvel écran ; un suivi dans l'admin ;
8. coût payé par MENAO, pour toutes les formules (à confirmer avec l'associé).

## Décision

1. **Qui déclare** : `einvoice_connections.ereporting_by` (`menao` | `autre` | null), réglé par
   `artisan_set_ereporting()` (patron seul, entreprise non déliée). Passer à MENAO fixe
   `ereporting_since` au jour même : rien d'antérieur n'est transmis, pour ne pas doubler ce que
   déclarait l'autre.
2. **Date de départ** : `ereportingFrom()` (@menao/core) = le plus tard du 1er septembre 2027 et de
   `ereporting_since`. Au bac à sable seulement, le secret `EREPORTING_TEST_FROM` avance la date
   pour les essais ; il est ignoré en production.
3. **Éléments à transmettre** : `ereporting_items()` (clé de service) les calcule depuis les
   factures figées (ADR 0502), sans table de file :
   - une vente par facture à un particulier, avoir compris (montants négatifs), à sa date
     d'émission ;
   - si l'entreprise est au réel et à l'encaissement (`ereportingPaymentsRequired`), un
     encaissement pour une facture de travaux réglée (paiement Stripe ou règlement noté), un
     encaissement négatif pour un avoir remboursé (noté ou par Stripe), et la retenue de garantie
     payée, répartie selon les taux de la facture de solde.
   Les clients professionnels (SIREN ou TVA intracommunautaire sur la facture figée) sont exclus :
   leur facture électronique fera la déclaration (lot E).
4. **Jamais de doublon** : chaque élément a un identifiant stable (`tx-`, `enc-`, `rbt-`, `ret-`
   suivi de l'identifiant de la facture ou du paiement), envoyé comme `external_id` et gardé dans
   `einvoice_reports`. Un élément transmis n'est plus jamais proposé ; un élément refusé est
   retenté 5 fois, puis laissé à l'équipe.
5. **Aucune donnée du client** : seuls la date, la catégorie, les totaux et les sous-totaux par
   taux partent chez SUPER PDP (`b2cTransactionPayload`, `b2cPaymentPayload`).
6. **Envoi** dans la relève existante (`einvoice-sync`, toutes les 15 minutes), pour une entreprise
   reliée seulement : le régime de TVA est donné à SUPER PDP la première fois et à chaque
   changement (`vat_pushed`) ; sans régime confirmé, rien n'est transmis (erreur `regime_tva`). Les
   ventes partent avant les encaissements, par lots de 50 ; un lot refusé est renvoyé élément par
   élément pour isoler le fautif. Puis les états (`pending`, `to_send`, `sent`, `error`) et la
   dernière déclaration au fisc (`/v1.beta/ereportings`) sont relus. Une panne n'arrête pas la
   relève des factures reçues.
7. **Écrans** : partie « Ventes aux particuliers » du bloc « Facture électronique » de Mon
   entreprise (site et appli) ; mention sous chaque facture d'Argent (site et appli) et du dossier
   du chantier (site) : « Déclarée », « Transmise », « À transmettre », « En correction » ou
   « Client pro », lue par `my_invoice_ereporting()` (patron et chefs). L'admin (Suivi technique ›
   Factures électroniques) montre le déclarant, les éléments transmis ou en correction, la
   dernière déclaration et l'erreur.
8. **Délier** arrête les envois (seule une entreprise reliée transmet) ; ce qui est déjà déclaré
   reste chez SUPER PDP.

## Conséquences

- Aucun envoi réel avant le 1er septembre 2027, ni avant le contrat de production : l'interrupteur
  `factures_electroniques_actives` reste fermé ; les essais se font au bac à sable.
- TODO(legal), à faire confirmer par l'expert-comptable : catégorie « fourniture et pose »,
  encaissements selon le régime, franchise en base (transmise sans TVA), code d'exigibilité
  (`tax_due_date_type_code` 72), correspondance réel normal → mensuel, absence de mandat alors que
  MENAO émet les factures.
- Le coût (environ 0,01 € par jour déclaré et par entreprise) est payé par MENAO ; à confirmer
  avec l'associé.
