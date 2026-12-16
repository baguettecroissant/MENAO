# ADR 0497 — Factures reçues par e-mail (F-304, lot 115 C)

Date : 16/12/2026 · Statut : accepté · Complète les ADR 0495 (pièces « À vérifier »), 0186
(dépenses), 0466 (l'argent au patron seul) et 0017 (notifications)

## Contexte

L'ADR 0495 a posé la boîte « À vérifier » et gardé pour plus tard l'adresse e-mail de transfert :
seule la valeur `email` de la source existait. Les fournisseurs envoient leurs factures par
e-mail ; l'artisan doit aujourd'hui les enregistrer puis les déposer. Maquette validée : P115Boite
(lot 115), bloc « Ou transférez-les par e-mail ».

## Décisions (validées le 16/12/2026)

1. **Une adresse e-mail par entreprise** sur `factures.menao.fr`, reçue par Resend. À donner à ses
   fournisseurs, ou pour transférer ses factures.
2. **Tout ce qui y arrive va dans « À vérifier »** (source « Reçue par e-mail »), lu par l'IA,
   jamais compté avant la validation du patron (ADR 0495, inchangé).
3. **Le patron seul** (droit « argent », ADR 0466) voit l'adresse et les pièces.
4. **Seules les pièces jointes PDF et images (JPEG, PNG) sont lues.** Le texte du message, son
   objet et son expéditeur ne sont ni lus, ni gardés, ni journalisés.
5. **20 pièces par message, 10 Mo chacune.** Le reste est refusé, avec une explication.
6. **Le patron est prévenu une fois par message** : « 2 factures reçues par e-mail » / « Point P
   et Rexel sont lues. À vérifier dans Dépenses. » (application et push, pas d'e-mail).

## Choix faits en codant

- **Forme de l'adresse** : `<slug du nom>.<suffixe>@factures.menao.fr`. Le slug vient du nom
  commercial (à défaut la raison sociale) : sans accents, minuscules, tirets, 24 caractères au
  plus. Le suffixe compte **8 caractères** (la maquette en montre 4, à titre d'exemple) d'un
  alphabet de 31 signes sans `i`, `l`, `o`, `0` ni `1`, soit environ 40 bits, tirés par la base
  (`gen_random_bytes`, sans biais). L'adresse est gardée en minuscules et retrouvée sans tenir
  compte de la casse.
- **Créée à la première demande** (`artisan_expense_inbound_address`), pas pour tous les artisans
  d'un coup : une entreprise qui n'ouvre jamais Dépenses n'a pas d'adresse.
- **Nouvelle adresse en cas de fuite** : la fonction `artisan_rotate_expense_inbound_address`
  existe et est testée (l'ancienne adresse cesse aussitôt de recevoir). **Aucun bouton** ne
  l'appelle : il n'est pas sur la maquette (voir Points ouverts).
- **Image de signature** : une image affichée dans le corps du message (`content_disposition`
  « inline » avec un `content_id`) de moins de 50 Ko est ignorée sans rien dire (logo,
  pictogramme). Une photo insérée par un téléphone est bien plus lourde et reste lue ; un PDF
  est toujours lu.
- **Les 20 pièces sont les 20 premières** du message, signatures écartées. Une pièce d'un type
  refusé prend donc une place.
- **Message sans pièce jointe** : ignoré sans rien dire (c'est le cas d'un courrier indésirable).
- **Explication des pièces refusées** : envoyée **au patron seulement**, jamais à l'expéditeur
  (l'adresse ne doit pas servir de relais de courrier indésirable), par le système de
  notification (application, push **et e-mail**, type `factures_email_refusees`). Une par
  message, **trois par heure et par entreprise au plus**. Raisons : pièces en trop, plus de
  10 Mo, ni PDF ni image, liste « À vérifier » pleine (300 pièces, ADR 0495), trop de messages
  en une heure.
- **Plafond de messages** : 30 par heure et par entreprise. Au-delà, le message est ignoré et le
  patron prévenu (dans la limite ci-dessus).
- **Dans l'appli**, pas de bibliothèque de presse-papiers, et aucune nouvelle dépendance dans
  cette PR : l'adresse se sélectionne et le bouton « Copier ou partager » ouvre la feuille de
  partage du téléphone, qui propose « Copier » (comme le lien du calendrier dans l'appli).

## Technique

- **Interrupteur en base** : `platform_settings.factures_email_actives`, **faux par défaut**.
  Fermé : `artisan_expense_inbound_address` renvoie null (le site et l'appli n'affichent aucun
  bloc, sans nouvelle version de l'appli le jour de l'ouverture), aucune adresse n'est créée, et
  `expense_inbound_target` ne trouve personne (un message reçu est ignoré).
- **Domaine** : constante `EXPENSE_INBOUND_DEFAULT_DOMAIN` (@menao/core), remplaçable par
  `EXPENSE_INBOUND_DOMAIN` (Edge Function), `NEXT_PUBLIC_EXPENSE_INBOUND_DOMAIN` (site) et
  `EXPO_PUBLIC_EXPENSE_INBOUND_DOMAIN` (appli). La base ne garde que la partie locale.
- **Tables** (migration `20261227090000_factures_par_email.sql`) :
  - `expense_inbound_addresses` (une ligne par entreprise) : RLS, lecture par le seul titulaire
    de la fiche (`app.my_owned_artisan_id()`), aucune écriture directe. À part de `artisans`,
    pour que le droit de lire la fiche ne donne jamais celui de lire l'adresse.
  - `expense_email_receipts` (entreprise, identifiant du message Resend, identifiant de la pièce
    jointe) : RLS sans politique, table technique. Gardée après la validation ou la mise à
    l'écart de la pièce, pour qu'un événement rejoué ne la recrée pas. Aucune donnée du message.
- **Fonctions** : `artisan_expense_inbound_address`, `artisan_rotate_expense_inbound_address`
  (patron), et pour l'Edge Function (clé de service) `expense_inbound_target`,
  `add_expense_email_piece` (inscrit la pièce jointe au registre et crée la pièce, non lue ;
  null si elle est déjà arrivée), `set_expense_email_piece_reading`, `notify_expense_email`,
  `notify_expense_email_refusal`. `add_expense_piece` (ADR 0495) n'est pas modifiée et refuse
  toujours la source `email`.
- **Edge Function `expense-email`** (nouvelle, `verify_jwt = false`) : webhook `email.received`
  de Resend.
  1. Signature Svix vérifiée à la main (`verifySvixSignature`, @menao/core) : sinon **401**.
  2. Destinataires (`to`, `received_for`) analysés ; adresse inconnue, réception fermée ou espace
     pro fermé : **200**, la même réponse qu'un message accepté, rien n'est fait ni révélé.
  3. Un événement par message dans `webhook_events` (`resend:email.received:<email_id>`) : déjà
     traité, rien de plus. Visible dans le suivi des notifications du back-office.
  4. Plafond horaire, puis liste des pièces jointes demandée à Resend
     (`GET /emails/receiving/{email_id}/attachments`) : le webhook ne porte ni le corps, ni les
     pièces, ni leur taille. Un échec renvoie **503**.
  5. Réponse **200**, puis traitement après la réponse (`EdgeRuntime.waitUntil`), trois pièces à
     la fois : téléchargement plafonné à 10 Mo, type réel vérifié sur les premiers octets
     (`detectFileType`, comme `expense-inbox`), métadonnées des images retirées, pièce rangée
     dans `expense-documents/<artisan>/a-verifier/…`, **inscrite puis lue** (lecture partagée
     `_shared/expense-reading.ts`, compteur horaire de l'entreprise : au-delà, la pièce reste
     « non lue »). Une pièce est donc dans la boîte avant d'être lue : un traitement interrompu
     laisse des pièces non lues, jamais perdues.
  6. Notification du patron, puis événement marqué traité. Des pièces en échec (téléchargement,
     rangement) laissent l'événement « en échec » dans le suivi.
- **Pourquoi après la réponse** : lire 20 pièces peut prendre plusieurs minutes (25 s par appel
  au modèle, une reprise), plus que ce qu'un webhook doit attendre. Pas de file en base : le
  registre et l'ordre « ranger, inscrire, lire » suffisent à ne rien perdre ni doubler.
- **Notifications** (migration `20261227080000_types_factures_par_email.sql`, à part) :
  `factures_email_recues` (ajoutée à la liste sans e-mail de `app.email_wanted`) et
  `factures_email_refusees`. Textes dans `packages/emails/src/content.ts`. Non copiées à
  l'équipe (elles ne sont pas dans la liste de `app.share_notification_with_team`).
- **Logique pure** dans `packages/core/src/expense-inbound.ts` (slug, forme de l'adresse, analyse
  du destinataire, tri des pièces jointes, signature Svix), testée avant le reste. Le slug est
  aussi écrit en SQL (`app.expense_inbound_slug`), avec les mêmes cas dans les deux suites de
  tests.
- **Écrans** : site, `components/pro/expense-inbox.tsx` (bloc à droite du dépôt, deux colonnes
  dès 1024 px, empilées en dessous) ; appli, `expense-email-card.tsx`, dans Dépenses, sous les
  boutons « Photo » et « Saisir », au-dessus de « À vérifier ».

## Sécurité

- **L'expéditeur n'est pas authentifié.** SPF, DKIM et DMARC ne sont pas regardés : un
  fournisseur légitime peut échouer, et un transfert casse souvent ces contrôles. **L'adresse est
  le secret** : qui la connaît peut déposer une pièce. D'où le suffixe non devinable, la boîte
  « À vérifier » (rien n'entre dans les comptes sans le patron) et la possibilité de changer
  d'adresse.
- **Signature du webhook** obligatoire (HMAC-SHA256, horodatage à cinq minutes près, comparaison
  en temps constant). Sans le secret, la fonction refuse tout.
- **Rien n'est répondu à l'expéditeur**, jamais : ni accusé de réception, ni refus.
- **Contenu des pièces** : type vérifié sur le contenu, jamais sur le nom ni le type annoncés ;
  10 Mo au plus, y compris pendant le téléchargement ; le lien de téléchargement vient de l'API
  de Resend (HTTPS exigé). La consigne de lecture traite le contenu de la pièce comme une donnée
  (ADR 0186).
- **Abus** : 30 messages par heure et par entreprise, 20 pièces par message, 300 pièces en
  attente, 60 lectures par heure (partagées avec le reste des dépenses), 3 explications par
  heure.
- **Journaux** : codes d'erreur et compteurs seulement (CLAUDE.md règle 11).

## Mise en service (rien n'est fait par cette PR)

1. **Migrations** : `20261227080000_types_factures_par_email.sql` puis
   `20261227090000_factures_par_email.sql`.
2. **Edge Functions** : déployer `expense-email` (nouvelle) et `notify` (nouveaux textes de
   `packages/emails`).
3. **Resend** : ajouter `factures.menao.fr` comme domaine de réception.
4. **DNS (Cloudflare)** : poser sur `factures.menao.fr` l'enregistrement **MX** donné par le
   tableau de bord de Resend (valeur et priorité à recopier telles quelles), puis attendre que
   Resend l'indique vérifié. Ne pas toucher aux MX de `menao.fr` (Google Workspace).
5. **Webhook Resend** : événement `email.received`, vers
   `https://<projet>.supabase.co/functions/v1/expense-email`. Relever son secret de signature.
6. **Secrets de la fonction** : `RESEND_INBOUND_WEBHOOK_SECRET` (le secret `whsec_…` du webhook),
   et une clé API Resend qui peut lire les e-mails reçus : `RESEND_INBOUND_API_KEY`, à défaut
   `RESEND_API_KEY` déjà en place. Facultatif : `EXPENSE_INBOUND_DOMAIN` si le domaine n'est pas
   `factures.menao.fr`.
7. **Essai, réception encore fermée** : un message envoyé à une adresse quelconque du domaine
   doit apparaître « livré » côté Resend, sans rien créer.
8. **Ouvrir** : passer `factures_email_actives` à `true` (éditeur SQL :
   `update public.platform_settings set value = 'true' where key = 'factures_email_actives';`,
   ou `admin_set_platform_setting` depuis une session admin, journalisé). Le bloc apparaît sur le
   site et dans l'appli sans nouvelle version. Refermer : la même valeur à `false`.
9. **Essai réel** : copier l'adresse depuis Dépenses, y envoyer un PDF, vérifier la pièce dans
   « À vérifier », la notification, puis le suivi des notifications du back-office.

## Points ouverts

- **Non documenté par Resend**, donc non supposé ici : la taille maximale d'un message et d'une
  pièce jointe, les reprises automatiques d'un webhook en échec (la fonction renvoie 503 pour en
  profiter si elles existent, et reste idempotente), et le droit que doit avoir la clé API pour
  lire les e-mails reçus (d'où `RESEND_INBOUND_API_KEY`, à part).
- **Durée d'une Edge Function après sa réponse** : à vérifier sur le projet. Si elle est coupée,
  les pièces déjà inscrites restent, non lues ; les suivantes ne sont pas reçues et l'événement
  reste « bloqué » dans le suivi, sans reprise automatique.
- **Pièce en échec** (téléchargement, rangement) : visible dans le suivi du back-office, mais le
  patron n'en est pas prévenu, et rien ne rejoue l'événement tout seul.
- **Bouton « Changer d'adresse »** (fuite) : la fonction existe, l'écran reste à dessiner. En
  attendant, aucun moyen pour l'équipe de le faire à la place du patron.
- **Vraie copie en un toucher dans l'appli** : demande `expo-clipboard` (nouvelle dépendance et
  nouvelle version de l'appli).
- **Interrupteur dans Réglages** du back-office : aujourd'hui par SQL ou par la fonction.
- **Un message adressé à plusieurs entreprises** (trois au plus) est téléchargé et lu une fois
  par entreprise.
- **Registre `expense_email_receipts`** : jamais purgé.
- **Photos HEIC et autres formats** : refusés (ni PDF, ni JPEG, ni PNG), comme au dépôt.
- `TODO(legal)` : durée de conservation des pièces reçues par e-mail et du registre ; données de
  tiers contenues dans les pièces transférées (factures et coordonnées d'un fournisseur, d'un
  client) ; information à donner à l'artisan sur cette adresse ; mention de Resend comme
  sous-traitant pour la réception des e-mails. Rien n'est tranché ici.
- Les tests pgTAP (`242_factures_par_email.test.sql`) n'ont pas tourné en local (pas de Docker) :
  syntaxe vérifiée avec pglast seulement.
