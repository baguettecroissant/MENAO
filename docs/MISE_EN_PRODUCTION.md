# Plan de mise en production de MENAO

Liste ordonnée de tout ce qu'il faut faire pour passer de la page d'attente (site branché sur Supabase **staging**) à un site ouvert au public sur la **production**. À tenir à jour : cocher au fur et à mesure, et noter les écarts.

**Qui fait quoi** :
- **Toi** : comptes, paiements, clés secrètes, réglages des tableaux de bord (Vercel, Supabase, Stripe, Google, Apple). Les clés ne passent jamais par le dépôt ni par Claude (CLAUDE.md, règle 1).
- **Claude** : code, scripts, vérifications. Claude n'agit sur la **production** qu'avec ton accord explicite, donné au moment même.
- **Ensemble** : ce que Claude prépare et que tu valides ou appliques.

Projets Supabase : staging `izwdfxynzegntubminth`, production `ffidtbwxiyqybyfdqmkj` (CLAUDE.md).

## État au 21/12/2026

Le site est hébergé sur **Cloudflare Workers** (OpenNext, ADR 0407), et non plus sur Vercel. Les mentions de Vercel plus bas valent pour Cloudflare. Les variables publiques du site sont dans les variables GitHub du dépôt, et la mise en ligne se fait avec le script local (`opennextjs-cloudflare build`, puis `wrangler deploy`).

**Fait**
- **menao.fr branché sur la production** : `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` de la production, `NEXT_PUBLIC_OAUTH_PROVIDERS=google,apple`. Pour revenir en arrière, la version Cloudflare branchée sur staging reste disponible.
- **Base de production** : migrations appliquées, fonctions déployées, données de référence et prospects en place. Deux artisans réels seulement (aucune donnée de démonstration).
- **Google** : adresse de retour de la production ajoutée au client OAuth, nouveau secret posé dans Supabase. La redirection vers Google a été vérifiée.
- **Apple** : domaine et adresse de retour de la production ajoutés au Services ID `fr.menao.web`, clé dédiée à la production. Redirection vers Apple vérifiée. **Le secret client expire le 19/06/2027** (celui de staging, le 15/04/2027) : le refaire avec `scripts/apple-client-secret.mjs`.
- **Vapi (secrétaire Manon)** : assistantes, outils et numéro repointés vers les fonctions de production, avec un identifiant « MENAO production » et un nouveau `VAPI_SERVER_SECRET`. Staging n'a plus de voix. Aucun numéro n'est encore attribué à un artisan (`secretary_numbers` vide).
- **Resend, factures reçues par e-mail** : l'unique webhook `email.received` (limite de l'offre gratuite) envoie désormais vers `expense-email` de la production, avec `RESEND_INBOUND_WEBHOOK_SECRET`. Staging ne reçoit plus ces factures.
- **Brevo (SMS)** : compte MENAO FRANCE séparé, `BREVO_API_KEY` et `SMS_SENDER=MENAO` posés. Clé vérifiée.
- **Autres secrets** : `DOCUSEAL_OTP=email`, `EINVOICE_TOKEN_KEY` (nouvelle valeur).
- **DocuSeal, webhook live** : vers `signature-webhook` de la production, signé en HMAC. Le secret est posé dans `DOCUSEAL_WEBHOOK_SECRET`, et l'événement d'essai a été reçu et accepté.

**Reste à faire**
- **DocuSeal, clé API** : la production utilise encore la clé du **mode test**, partagée avec staging. Les signatures faites en production seraient donc des documents de test, et leurs événements partiraient vers staging (webhook du mode test). Le mode live de l'API demande l'**offre Pro** (abonnement par utilisateur, plus 0,20 $ par document signé). Une fois l'offre prise, poser la clé live dans `DOCUSEAL_API_KEY`. Le webhook live est déjà prêt.
- **Connexion de l'administrateur** : `tim@menao.fr` doit choisir son mot de passe (« Mot de passe oublié »), puis activer la double authentification.
- **Supabase Pro** : carte à ajouter début janvier 2027.
- **Crédits SMS Brevo** : aucun SMS ne part tant qu'aucun pack n'est acheté.
- **Application mobile** : encore branchée sur staging ; build de production à décider.
- **Expo** (`EXPO_ACCESS_TOKEN`, facultatif), **Meta Ads** (jeton d'utilisateur système), **SuperPDP** de production (après le contrat).
- **Comptes de l'équipe** : Mickaël et les conseillers.
- **Essai d'un appel réel** à la secrétaire en production.

---

## Phase A — Préalables (avant de toucher à la production)

### Comptes et abonnements (Toi)
- [ ] **Supabase** : offre payante pour le projet de production (sauvegardes quotidiennes, pas de mise en pause, limites plus hautes). Vérifier la **région** : la spec demande `eu-west-1` ; staging est à Londres (`eu-west-2`), un écart déjà signalé.
- [ ] **Vercel** : passage en **Pro**. L'offre gratuite (Hobby) interdit l'usage commercial. Garder le plafond de dépenses (spec §4.4).
- [ ] **Stripe** : activer le compte en mode réel (identité de l'entreprise, compte bancaire). Pour **Connect** : profil de plateforme, image de marque des pages d'inscription des artisans (nom, icône et couleur de MENAO : ce sont aussi ceux de la fenêtre de connexion Stripe du formulaire intégré, ADR 0215), et décision sur la migration vers Accounts v2, laissée en suspens (ADR 0011).
- [ ] **DocuSeal** : compte de production (UE), offre adaptée au volume de signatures.
- [ ] **Resend** : offre adaptée au volume. L'offre gratuite est limitée à 100 e-mails par jour, en tout.
- [ ] **Apple Developer** (compte particulier choisi) et **Google Play Console** : nécessaires pour l'app (phase E) et pour « Se connecter avec Apple ».
- [ ] **Sentry** : projet ou environnement de production.
- [ ] **Surveillance externe** de `/sante` et page d'état : voir `docs/EXPLOITATION.md` (§ 2).
- [ ] **Test de restauration** d'une sauvegarde de production avant l'ouverture : voir `docs/EXPLOITATION.md` (§ 1).

### Juridique (Toi, avec l'avocat)
- [ ] Valider les points marqués `TODO(legal)` dans le code (`git grep "TODO(legal)"`), une quarantaine aujourd'hui. Les principaux :
  - CGU, CGV artisans, politique de confidentialité (y compris Google et Apple comme fournisseurs d'identité, ADR 0108), mentions légales ;
  - droit de rétractation, valeur de la signature électronique ;
  - description publique du classement (P2B, art. L111-7, ADR 0105) ;
  - partage des notes des clients (décision D11, ADR 0106).
- [ ] Fournir l'**identité de l'éditeur** du site pour les mentions légales.
- [ ] Trancher les décisions marquées [À VALIDER] dans la spec.

### Code (Claude, puis PR)
- [ ] Remplacer les versions « brouillon » des documents légaux (`packages/core/src/legal.ts`, `LEGAL_DOCUMENT_VERSIONS`) par les versions définitives datées, et publier les textes validés sur `/cgu`, `/cgv-artisans`, `/confidentialite` et `/mentions-legales`.
- [ ] Lever les `TODO(legal)` une fois les réponses connues.
- [ ] Renommer l'un des deux « Score MENAO » (moyenne des avis sur la fiche, ou score de classement, ADR 0105), selon ta décision.

---

## Phase B — Base de production (Supabase)

### Base de données (Ensemble ; Claude avec ton accord)
- [ ] Lier la CLI au projet de production, en vérifiant deux fois `supabase/.temp/project-ref`.
- [x] Appliquer toutes les migrations : `supabase db push`. Elles créent aussi les extensions, les espaces de stockage (buckets privés), les tâches planifiées (`pg_cron`) et les données de référence (formules, métiers, communes, gamification, paramètres).
- [ ] Vérifier : liste des tâches planifiées (`cron.job`), espaces de stockage, et paramètre `client_ratings_visible` à `false`.
- [ ] **Ne pas** appliquer `supabase/seed.sql` (données fictives) ni `supabase/scripts/demo-artisans-06.sql`.

### Fonctions (Claude avec ton accord ; secrets : Toi)
- [ ] Déployer les 17 fonctions : `analyze-need`, `billing-checkout`, `billing-portal`, `connect-onboarding`, `deposit-checkout`, `link-checkout` (paiement depuis le lien du devis, sans compte, ADR 0491), `refund-create` (remboursement par carte d'un trop-perçu après un avenant, ADR 0489), `generate-pdf`, `notify`, `process-upload`, `quote-from-voice`, `rge-check`, `signature-create`, `signature-webhook`, `sirene-check`, `stripe-webhook`, `transcribe`, ainsi que `commercial-invite` (invitation des commerciaux, ADR 0205) et `staff-invite` (invitation de l'équipe, ADR 0210) (`supabase functions deploy … --use-api`). `rge-check` lit l'annuaire RGE public de l'ADEME : aucune clé à fournir.
- [ ] Secrets des fonctions (tableau de bord, Edge Functions puis Secrets) :
  - `SITE_URLS` : `https://menao.fr,https://www.menao.fr` (sans localhost ni Vercel) ;
  - Stripe : `STRIPE_SECRET_KEY` (clé réelle `sk_live_…`), plus les quatre valeurs écrites par `scripts/stripe-setup.mjs` (phase C) : `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_WEBHOOK_SECRET`, `STRIPE_TAX_RATE_ID`, `STRIPE_PORTAL_CONFIGURATION_ID`, et la clé publique réelle `STRIPE_PUBLISHABLE_KEY` (`pk_live_…`, pré-remplissage du compte de paiement des artisans et formulaire Stripe intégré, ADR 0204 et 0215) ;
  - DocuSeal : `DOCUSEAL_API_KEY`, `DOCUSEAL_WEBHOOK_SECRET` (et `DOCUSEAL_API_URL` pour l'UE, `DOCUSEAL_OTP`) ;
  - e-mails : `RESEND_API_KEY` (clé propre à la production), `EMAIL_FROM` ;
  - notifications : `NOTIFY_SECRET` (nouvelle valeur aléatoire) et `EXPO_ACCESS_TOKEN` (push) ;
  - IA : `ANTHROPIC_API_KEY` (tous les appels à Claude, ADR 0518) et `MISTRAL_API_KEY` (transcription ; aucune clé OpenRouter en production), et facultativement `AI_ANALYZE_MODEL`, `AI_ANALYZE_FALLBACK_MODEL`, `AI_QUOTE_MODEL`, `AI_TRANSCRIBE_MODEL` ;
  - Sirene : `INSEE_API_KEY`.
- [ ] Secrets du coffre (Vault), sans lesquels aucune notification ne part : `menao_notify_url` (adresse de la fonction `notify` de production) et `menao_notify_secret` (la même valeur que `NOTIFY_SECRET`).

- [ ] Déposer les vidéos de l'aide à l'inscription dans le compartiment public `aide-videos` (ADR 0349) : `SUPABASE_ACCESS_TOKEN=… node scripts/aide-videos.mjs --project ffidtbwxiyqybyfdqmkj --dossier medias/films/aide/sortie` (versions légères fabriquées hors dépôt).
- [ ] Recrutement des conseillers (ADR 0380) : régler le barème des primes (Réglages › Commerciaux), puis poser au moins une réunion d'information avec son lien de visio (Apporteurs › Candidats › Gérer les réunions) avant de diffuser `/devenir-conseiller`.
- [ ] Rythme des conseillers (ADR 0381) : saisir l'objectif commun et ses dates (Lancement › Rythme › Régler les objectifs) ; faire valider la clause d'objectifs du contrat des conseillers par l'avocat avant les premières signatures.
- [ ] Factures reçues par e-mail (ADR 0497) : migrations, fonctions `expense-email` et `notify`, domaine de réception `factures.menao.fr` dans Resend et son enregistrement MX, webhook `email.received`, secrets `RESEND_INBOUND_WEBHOOK_SECRET` et `RESEND_INBOUND_API_KEY`, puis `factures_email_actives` à `true` (étapes dans l'ADR). Fermé par défaut.
- [ ] Recrutement avec CV (ADR 0382) : migrations, puis redéployer `process-upload` et `notify` ; vérifier que les sessions anonymes sont actives sur le projet (dépôt du CV).

### Authentification (Ensemble)
- [ ] `scripts/supabase-auth.mjs --project ffidtbwxiyqybyfdqmkj --production oui --site-url https://menao.fr --extra-urls https://www.menao.fr --app-urls menao://** --smtp oui` (avec la clé SMTP Resend de production) :
  - adresse du site, adresses de retour autorisées (jamais `exp://**` en production), modèles d'e-mails français, envoi par Resend.
- [ ] Réglages à vérifier dans le tableau de bord :
  - confirmation de l'e-mail obligatoire ;
  - mot de passe d'au moins 8 caractères ;
  - nouvelle authentification pour changer de mot de passe ;
  - **sessions anonymes activées** (recherche sans compte, ADR 0012) ;
  - double authentification TOTP activée (back-office, ADR 0008).
- [ ] **Google** :
  - ajouter `https://ffidtbwxiyqybyfdqmkj.supabase.co/auth/v1/callback` aux adresses de retour de l'identifiant OAuth ;
  - activer Google dans Supabase avec l'ID et le secret ;
  - passer l'application Google de « Test » à **« Production »**, sinon seuls les testeurs déclarés peuvent se connecter ;
  - faire vérifier l'identité de MENAO (nom, logo, pages confidentialité et CGU accessibles sans le code d'accès) ;
  - option : domaine personnalisé chez Supabase (payant), pour afficher menao.fr au lieu de l'adresse technique sur l'écran de Google.
- [x] **Apple** (ADR 0108, étapes B à E) :
  - Services ID et clé ; adresse de retour de production ;
  - secret client dans Supabase, **à renouveler tous les 6 mois** (mettre un rappel) ;
  - déclaration de menao.fr et `notifications@menao.fr` pour les adresses e-mail masquées.

### Comptes de l'équipe (Toi)
- [ ] Créer les comptes administrateurs et support (README, « Créer un administrateur »), puis activer la double authentification à la première connexion.

---

## Phase C — Paiements, signature et services

- [ ] **Stripe, mode réel** : `scripts/stripe-setup.mjs` avec la clé réelle et `--webhook-url https://ffidtbwxiyqybyfdqmkj.supabase.co/functions/v1/stripe-webhook`.
  - Le script synchronise aussi la liste des événements du webhook : le relancer (staging et production) après l'ajout d'un événement, par exemple `invoice.paid` pour le programme Partenaires (F-59, ADR 0136).
  - Il crée aussi le coupon du parrainage `menao-parrainage-1-mois` (F-60, ADR 0137) : sans lui, les mois offerts ne peuvent pas être posés.
- [ ] **Parrainage** (ADR 0137) : inscrire les conditions du parrainage dans les CGV artisans [TODO(legal)].
- [ ] **Programme Partenaires** (ADR 0136) : régler les montants par défaut dans le back-office (Argent → Partenaires) avant de créer le premier partenaire ; faire relire le contrat partenaire (mention « Publicité » ou « Collaboration commerciale », facturation des commissions) [TODO(legal)].
  - Il crée les produits et prix (150, 500 et 1 500 € HT par mois, ADR 0010), la TVA à 20 %, le portail client et les webhooks (abonnements et Connect).
  - Copier ensuite les valeurs écrites dans les secrets des fonctions.
  - Rappel (règle 12) : MENAO ne touche jamais l'argent des chantiers. Paiements directs sur le compte Connect de l'artisan, sans commission ni `application_fee`.
- [ ] **Vérifier les formules ouvertes** : `plans.ouverte`. Aujourd'hui, seule « Base » est ouverte.
- [ ] **Virement bancaire** pour les comptes connectés : à confirmer avec Stripe (spec, « à confirmer »).
- [x] **DocuSeal** : webhook vers `https://ffidtbwxiyqybyfdqmkj.supabase.co/functions/v1/signature-webhook`, avec son secret.
- [ ] **Resend** : vérifier que le domaine menao.fr est toujours vérifié, et créer une clé d'API distincte pour la production. Option recommandée : un sous-domaine d'envoi dédié (`mail.menao.fr`), voir les mails séparés de l'équipe.

---

## Phase D — Site (Vercel)

- [ ] **Staging déplacé** sur `staging.menao.fr` (déploiements d'aperçu ou projet séparé), toujours branché sur Supabase staging. Mettre à jour `SITE_URLS` et l'adresse du site de staging.
- [x] **Variables de production** (Toi) :
  - `NEXT_PUBLIC_SITE_URL=https://menao.fr` ;
  - `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` de la **production** ;
  - `NEXT_PUBLIC_OAUTH_PROVIDERS=google,apple` ;
  - Sentry : `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` ;
  - **garder `PRELAUNCH_ACCESS_CODE`** pour l'instant : la page d'attente reste jusqu'à la phase G ;
  - `ALLOW_INDEXING` reste absent (robots fermés).
- [ ] **Redéployer**, puis tester : accueil, recherche, inscription, connexion par e-mail, Google et Apple, et l'arrivée d'un e-mail de confirmation.

---

## Phase E — Application mobile

- [ ] **Variables EAS** de production : `EXPO_PUBLIC_SUPABASE_URL` et `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` de la production, `EXPO_PUBLIC_SITE_URL=https://menao.fr`, `EXPO_PUBLIC_OAUTH_PROVIDERS=google,apple`.
- [ ] **Builds de production** iOS et Android (EAS). Les notifications push fonctionneront enfin, ce qui est impossible dans Expo Go.
- [ ] **TestFlight** (iPhone) et **test interne** Google Play, avec l'équipe et quelques artisans.
- [ ] **Fiches des stores** :
  - visuels prêts (ADR 0097) ;
  - formulaires de confidentialité (« App Privacy » chez Apple, « Sécurité des données » chez Google) ;
  - coordonnées de « commerçant » demandées par le règlement européen sur les services numériques (adresse et téléphone professionnels).
- [ ] **Règle 10** : vérifier qu'aucun bouton ni lien d'achat d'abonnement n'apparaît dans l'app.
- [ ] **Soumission** aux revues d'Apple et de Google (plusieurs jours chez Apple).
- [ ] **Une fois publiée** : `NEXT_PUBLIC_APP_STORE_URL` et `NEXT_PUBLIC_PLAY_STORE_URL` dans Vercel (fenêtre « depuis votre poche » sur le site, ADR 0090).

---

## Phase F — Répétition générale

- [ ] **Parcours complet en production**, avec de vrais comptes de l'équipe :
  - client : recherche, demande, rendez-vous, devis, signature, acompte, suivi, réception, solde, avis ;
  - artisan : inscription, charte, documents, validation par l'admin, abonnement, Connect, devis, notation du client.
  - Paiements réels de petit montant, remboursés ensuite depuis le compte Stripe de l'artisan.
- [ ] **E-mails et push** : chaque notification arrive, et les liens ouvrent le bon écran (site et app).
- [ ] **Back-office** : validation d'un dossier, ticket, litige, avec la double authentification.
- [ ] **Audit d'accessibilité des pages connectées** et contrôle des performances (pages publiques en cache, spec §4.4).

---

## Phase G — Ouverture

- [ ] **Artisans du pilote (06)** inscrits, validés, abonnés et visibles **avant** d'ouvrir aux clients, pour qu'une recherche donne des résultats.
- [ ] **Retirer `PRELAUNCH_ACCESS_CODE`** dans Vercel et redéployer : la page d'attente disparaît (ADR 0101).
- [ ] **`ALLOW_INDEXING=true`**, redéployer, puis déclarer le site et le plan du site dans la Google Search Console.
- [ ] **DMARC** : passer de `p=none` à `p=quarantine` après quelques semaines de rapports sans anomalie.
- [ ] **Annonce** (films marketing, réseaux, formats courts).

---

## Phase H — Après l'ouverture

- [ ] **Surveiller** : Sentry, journaux Supabase, webhooks Stripe en échec, rebonds Resend, notifications en échec dans la base.
- [ ] **Rappels récurrents** : secret Apple tous les 6 mois, renouvellement de l'abonnement Apple Developer, attestations des artisans (géré par l'application, F-51).
- [ ] **Staging** : supprimer les artisans de démonstration (`supabase/scripts/demo-artisans-06-cleanup.sql`) s'ils ne servent plus.
- [ ] **Coûts** : suivre Vercel, Supabase, Resend, Stripe, DocuSeal et l'IA, et ajuster les plafonds.
