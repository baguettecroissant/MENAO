# ADR 0457 — Compte bloqué, lien de confirmation et effacement d'un compte

- Statut : accepté le 09/12/2026 (décisions cochées dans le document du test de A à Z, « commence
  le lot 7 »).
- Fonctionnalité : F-261, lot 7 du relevé du test de A à Z (points 148, 157 à 162).

## Contexte

La passe d'essai du test de A à Z (08/12/2026) a relevé :

- **157** : le lien de confirmation d'inscription (et de changement d'adresse) est cassé
  (« https://menao.fr&token_hash=… ») quand l'adresse de retour n'est pas dans la liste des
  adresses autorisées : Supabase retombe alors sur l'adresse du site, sans « ?next= », et le
  modèle colle « &token_hash » derrière.
- **159** : un compte bloqué (ADR 0285) garde l'accès à l'API jusqu'à l'expiration de son jeton
  (une heure au plus) : il peut encore lire et écrire.
- **161** : sur la page de connexion, ce jeton encore valide renvoie vers l'accueil, sans
  explication.
- **160** : la réponse de l'équipe à une demande de suppression arrive « dans son espace », que
  le compte bloqué ne peut plus ouvrir.
- **158** : aucun moyen d'effacer un compte dans le produit, d'où un effacement manuel.
- **162** : supprimer le compte efface en cascade la demande RGPD elle-même : plus aucune preuve
  qu'elle a été traitée dans le délai.
- **148** : le lien d'invitation d'un membre d'équipe a demandé plusieurs essais. Le modèle
  `invite.html` part déjà de l'adresse du site (`{{ .SiteURL }}`) : sur staging, c'est
  menao.fr, d'où une session ouverte sur menao.fr et non sur le site local d'essai. Ce n'est pas
  un défaut du produit, rien n'est changé.

## Décision

1. **Lien de confirmation** : `confirmation.html` et `email_change.html` testent
   `{{ if eq .RedirectTo .SiteURL }}`. Si Supabase est retombé sur l'adresse du site, le lien
   part de `/auth/confirm?token_hash=…` ; sinon, il reste tel quel. Sans « next »,
   `/auth/confirm` renvoie vers l'accueil du rôle, comme après Google ou Apple.
2. **Contrôle avant chaque requête de l'API** : `app.check_request()` est déclaré comme
   `pgrst.db_pre_request` du rôle `authenticator`. Pour un compte dont `banned_until` est dans le
   futur, PostgREST répond 403 (`PT403`, indice `compte_bloque`), même avec un jeton encore
   valide. Le contrôle coûte une lecture par clé primaire ; il ne touche ni les visiteurs ni la
   clé serveur. Le stockage et Realtime n'y passent pas : le blocage ferme les sessions, et le
   jeton expire en une heure au plus.
3. **Connexion** : sur les pages invité (connexion, inscription), une session vue dans le jeton
   est revérifiée auprès de Supabase Auth (`getUser`). Si la session est fermée, le jeton est
   retiré des cookies et la connexion s'affiche avec « Votre session a été fermée… ». L'erreur
   `user_banned` à la connexion devient « Votre accès à MENAO est bloqué… » (site et appli).
4. **Réponse de l'équipe** : la notification `reponse_support` porte le texte de la réponse,
   cité dans l'e-mail. Pour une demande de suppression, l'e-mail propose de répondre par la page
   Contact. La réponse type promet une confirmation « par e-mail ». Une nouvelle réponse type,
   « Suppression effectuée », est à envoyer juste avant l'effacement.
5. **Effacement d'un compte particulier** (`admin_erase_account`, admin en session aal2, via
   l'Edge Function `account-erase`) :
   - **Conditions** : il faut une demande de suppression ; les comptes pro sont refusés (ils se
     traitent avec l'équipe technique) ; le compte ne doit pas être déjà effacé ; aucun e-mail
     de réponse ne doit être encore en attente, puisque l'adresse est remplacée ensuite.
   - **Ce qui reste**, comme pièces de l'artisan : les chantiers, avec leurs devis, factures, PV,
     échanges et photos. Les avis publiés restent aussi, signés « Client MENAO ».
   - **Ce qui est supprimé** : les projets sans chantier, avec leurs demandes et leurs photos,
     les logements, les notifications, les appareils, les invitations d'artisans, les notes de
     l'artisan sur le client, la photo de profil et les dépôts personnels.
   - **Le compte** devient une coquille anonyme :
     - l'adresse e-mail devient `efface-<id>@menao.invalid` ;
     - le nom devient « Compte effacé », sans téléphone ;
     - les identités, les sessions et la double authentification sont supprimées ;
     - les métadonnées sont vidées ;
     - la connexion est bloquée pour cent ans ;
     - `app_metadata.erased_at` garde la date de l'effacement.
   - **Les tickets** perdent leurs coordonnées. La demande de suppression perd son texte libre
     et elle est close.
   - **Le stockage** : la base renvoie la liste des fichiers à retirer, et la fonction les
     supprime avec la clé serveur, car une suppression en SQL est interdite par Supabase.
   - **Journal** : l'effacement y est inscrit sous `compte.efface`.
6. **Trace anonymisée** : la table `account_erasures` garde, sans donnée personnelle ni
   identifiant du compte, les informations suivantes :
   - la date de la demande et son échéance ;
   - la date de l'effacement ;
   - le nombre de chantiers gardés ;
   - l'admin qui a effacé ;
   - le lien vers le ticket, tant qu'il existe.

   La RLS est activée : seule l'équipe lit la table, personne n'y écrit directement.

## Conséquences

- **Ordre des gestes affiché sur la fiche** :
  1. exporter les données si la personne le demande ;
  2. bloquer la connexion ;
  3. répondre « Suppression effectuée » ;
  4. une minute plus tard, cliquer « Effacer le compte ».
- **Ce qui reste manuel** : un compte pro, ou une suppression complète d'un compte pro.
- **TODO(legal)** : les durées de conservation sont à faire valider par l'avocat. Elles
  concernent les chantiers, les avis, les preuves d'acceptation des CGU (avec l'adresse IP) et
  les signalements.
- **Déploiement** :
  - pousser la migration ;
  - déployer `account-erase` et `notify`, qui embarque `packages/emails` ;
  - remettre les modèles d'e-mail `confirmation` et `email_change` dans la configuration
    d'authentification de staging puis de production.
