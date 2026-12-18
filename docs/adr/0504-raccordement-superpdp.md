# ADR 0504 — Facture électronique, lot B « raccordement à SUPER PDP » (F-313, lot 120)

## Contexte

Le lot C (ADR 0503) range dans « À vérifier » les factures électroniques des fournisseurs, mais
rien ne les apporte encore : il faut brancher la plateforme agréée choisie, SUPER PDP (ADR 0502).
Un compte développeur SUPER PDP (bac à sable, entreprises fictives) et une application OAuth
confidentielle existent depuis le 18/12/2026 ; le contrat de production attend le compte bancaire
de Menao France. La maquette du lot 120 et ses 8 décisions ont été validées le 18/12/2026 :

1. seul le patron relie l'entreprise (SUPER PDP vérifie le dirigeant) ;
2. MENAO paie la vérification d'identité et chaque facture reçue (à confirmer avec l'associé) ;
3. réception imposée dans le déroulé (adresse d'annuaire ouverte au SIREN) ;
4. adresse de facturation = SIREN seul ;
5. artisan qui reçoit déjà ailleurs : transfert proposé, jamais imposé ;
6. une seule autorisation, qui servira aussi à l'émission et à l'e-reporting (lots D et E) ;
7. relève toutes les 15 minutes, en attendant les notifications de SUPER PDP ;
8. une fois le contrat signé, bandeau non bloquant dans Argent.

## Décision

1. **Chaque artisan a son compte SUPER PDP** et autorise MENAO (OAuth 2.1, code d'autorisation +
   PKCE S256, état aléatoire à usage unique valable 30 minutes, seule son empreinte SHA-256 est
   gardée). En production, l'e-mail du patron et son SIREN sont pré-remplis ;
   `superpdp_send_and_receive=receive` impose l'adresse de réception. Au bac à sable, l'entreprise
   est fictive : rien n'est pré-rempli côté entreprise.
2. **Clés d'accès chiffrées** (AES-GCM, clé `EINVOICE_TOKEN_KEY` des fonctions serveur) dans
   `einvoice_connection_tokens`, table sans aucun droit hors clé de service. Le jeton de
   renouvellement (un an, changé à chaque usage) est réécrit aussitôt après chaque usage ; refusé
   (`invalid_grant`), le raccordement passe « à reconnecter » et ses clés sont effacées.
3. **État du raccordement** (`einvoice_connections`, lu par le patron et l'équipe MENAO) déduit de
   SUPER PDP par `@menao/core` (`einvoiceConnectionStatus`) : identité ou entreprise refusée →
   « refusée » ; vérification en cours → « en cours » ; adresse active → « reliée » ; adresse en
   attente ou en erreur (transfert depuis une autre plateforme : e-mail de confirmation, puis
   5 jours) → « transfert » ; aucune adresse → « ailleurs ». Les adresses « reply-to » ne comptent
   pas. Plus « à reconnecter » et « déliée ».
4. **Relève** (`einvoice-sync`, appelée toutes les 15 minutes par `pg_cron` + `pg_net`, secret
   partagé ; et `einvoice-connect` action `sync` à l'ouverture de Dépenses, au plus toutes les
   2 minutes) : état, puis `GET /v1.beta/invoices?direction=in&starting_after_id=` (identifiants
   strictement croissants), fichier d'origine par `?format=original`, réception du lot C
   (`_shared/einvoice-ingest.ts`, partagé avec `einvoice-receive`). Le curseur n'avance que sur une
   issue définitive ; une erreur passagère (stockage, boîte pleine, interrupteur fermé) arrête la
   relève, reprise à la suivante. 50 factures au plus par entreprise et par relève. Une
   notification par relève, jamais d'e-mail.
5. **Statuts renvoyés** (`POST /v1.beta/invoice_events`) : « Prise en charge » (`fr:204`) dès
   l'arrivée, « Refusée » (`fr:210`) avec un code motif et la note de l'artisan. Envoi effacé
   seulement si le statut à renvoyer n'a pas changé entre-temps ; refusé par la plateforme, il est
   retenté (5 fois au plus, puis laissé à l'équipe) ; un code motif refusé est renvoyé avec
   « AUTRE ». TODO(legal) : codes motifs à confirmer contre la norme XP Z12-012 et avec
   l'expert-comptable (« déjà payée » relève peut-être du litige `fr:207`).
6. **Délier** : révocation (RFC 7009), clés effacées, état « déliée » ; les factures déjà reçues
   restent dans MENAO, les suivantes restent chez SUPER PDP. « Recevoir dans MENAO » crée
   l'adresse au SIREN (annuaire `ppf`, production seulement : au bac à sable SUPER PDP crée
   l'adresse Peppol de l'entreprise fictive) ; « Garder l'autre »
   (`keep_elsewhere`) retire le bandeau.
7. **Retour** : `superpdp-oauth` (adresse enregistrée chez SUPER PDP) renvoie vers
   `/pro/entreprise?fe=…` ou, depuis l'appli, vers `/retour-application` puis
   `menao://pro-mon-entreprise?retour=facture_electronique` (ADR 0060). Origines limitées à
   `SITE_URLS`.
8. **Fermé** tant que l'interrupteur `factures_electroniques_actives` l'est (relève, bouton,
   bandeau). Plateforme réglée par `SUPERPDP_ENV` (`sandbox` sur staging aujourd'hui).
9. **Admin** : `admin_einvoice_connections()` (équipe MENAO) : état, dernière relève, erreur
   (code court), statuts en attente ou en échec. Aucun jeton, aucune donnée personnelle dans les
   journaux (codes courts seulement).

10. **Même entreprise que la fiche** (F-314, essai du 18/12/2026) : au retour de SUPER PDP,
    l'entreprise autorisée est lue avant tout enregistrement. En production, son SIREN doit être
    celui du SIRET vérifié (`einvoiceCompanyMatches`) ; sinon l'accès est révoqué aussitôt, rien
    n'est relié (un raccordement existant reste tel quel) et le patron voit « L'entreprise choisie
    chez SUPER PDP n'a pas le SIREN de votre fiche MENAO » (`?fe=autre_siren`, ou état d'appli
    `facture_electronique_siren`). Sans ce contrôle, les factures reçues seraient écartées sans
    bruit par `add_received_einvoice` (autre destinataire). Au bac à sable, entreprises fictives :
    toujours accepté.

## Conséquences

- Les webhooks de SUPER PDP (annoncés) remplaceront la relève programmée sans changer le reste.
- Production : contrat SUPER PDP au nom de Menao France, application de production
  (`SUPERPDP_CLIENT_ID`, `SUPERPDP_CLIENT_SECRET`, `SUPERPDP_ENV=production`), logo et nom MENAO
  dans leurs écrans, puis ouverture de l'interrupteur.
- Les lots D (émission) et E (e-reporting) réutilisent la même autorisation.
