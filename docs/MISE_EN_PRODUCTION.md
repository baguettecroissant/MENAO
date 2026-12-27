# Mise en production de MENAO

État réel de la production et liste de ce qu'il reste à faire avant l'ouverture complète. **Relevé le 21/12/2026, complété les 22, 25 et 27/12/2026** à partir du code, de la base de production et des tableaux de bord. À tenir à jour : cocher au fur et à mesure et dater chaque relevé.

**Qui fait quoi**
- **Toi** : comptes, dépenses, mots de passe, codes de vérification, décisions d'associés.
- **Claude** : code, scripts, réglages et vérifications. Sur la **production**, Claude n'agit qu'avec ton accord donné sur le moment. Les clés ne passent jamais par le dépôt (CLAUDE.md, règle 1) et ne sont jamais affichées.

**Projets**
- Supabase **production** : `ffidtbwxiyqybyfdqmkj` (eu-west-1). **Staging** : `izwdfxynzegntubminth`, réservé aux essais et aux démonstrations.
- Site : **Cloudflare Workers** (OpenNext, ADR 0407), Worker `menao-web`, routes `menao.fr/*` et `www.menao.fr/*`. Vercel n'est plus utilisé.

---

## 1. Où en est-on (21/12/2026, complété le 27/12/2026)

| Domaine | État |
|---|---|
| **Site menao.fr** | En ligne, branché sur la **production** depuis le 21/12/2026. Vitrine ouverte et indexable (`SITE_OPEN = true`, ADR 0387). |
| **Demandes de devis** | Fermées. Ouverture réglée au **1er avril 2027** (`requests_opening`, ADR 0501), modifiable depuis le back-office. |
| **Paiements** | Ouverts dans le code le 22/12/2026 (`PAYMENTS_OPEN = true`, `packages/core/src/launch.ts`). |
| **Base** | Toutes les migrations appliquées (dernière : `20270130100000`, le 27/12/2026), 61 tâches planifiées, 23 espaces de stockage. Structure comparée à celle de staging le 27/12/2026 : identique, coffre `menao_notify_url` et `menao_notify_secret` en place. Données réelles, plus la démonstration des commerciaux. |
| **Fonctions** | 54 fonctions déployées, dont `artisan-agent` (l'assistante de l'espace artisan) depuis le 27/12/2026. |
| **Bibliothèque d'ouvrages** | 4 323 ouvrages actifs, chargés hors du dépôt (données dans `medias/bibliotheque`, hors Git). |
| **Connexion** | E-mail (envoi par Resend), Google et Apple actifs. Google ouvert à tous, nom et logo MENAO validés le 22/12/2026 (projet `menao-511802`). Réglages alignés sur staging le 22/12/2026. |
| **Stripe** | Clés **réelles** en place, remises le 25/12/2026 (voir § 6). Webhooks (abonnements et Connect, 7 événements chacun) essayés le 25/12/2026, prix des 3 formules et de la recharge créés. Carte et prélèvement SEPA actifs. Compte bancaire rattaché, virements quotidiens, fuseau de Paris, logo et e-mail d'assistance en place (22/12/2026). **Paiements et virements activés par Stripe le 22/12/2026**, identité du représentant validée ; Stripe vérifie encore l'adresse du site. |
| **Formules** | Base 150 €, Premium 350 €, Ultimate (`entreprise`) 950 € HT par mois, toutes ouvertes. |
| **Signature (DocuSeal)** | Webhook **live** vers la production, signé en HMAC, essai reçu. Mais la clé API est encore celle du **mode test** : voir § 2. |
| **E-mails (Resend)** | Clé de production en place, remise le 25/12/2026 (voir § 6). Le webhook `email.received` (factures reçues par e-mail) pointe vers la production, mais la fonction reste fermée (`factures_email_actives = false`). |
| **SMS (Brevo)** | Compte MENAO FRANCE, clé et expéditeur « MENAO » posés. **Aucun crédit SMS** : rien ne part. |
| **Secrétaire vocale (Vapi)** | Assistantes, outils et numéro 04 15 87 07 84 branchés sur la production. Consigne et huit outils de la secrétaire publiés le 27/12/2026 (ADR 0604). Numéro partagé enregistré dans `secretary_numbers` le 27/12/2026 : un artisan Premium ou Ultimate peut y renvoyer sa ligne. Un appel direct, sans renvoi, n'est rattaché à personne : une phrase, puis la ligne raccroche. Staging n'a plus de voix. |
| **IA** | Claude en direct (`ANTHROPIC_API_KEY`, ADR 0518), Mistral pour la transcription. |
| **Notifications push** | Web push (clés VAPID) prêt. Appli : sans jeton Expo, facultatif. |
| **Facture électronique (SuperPDP)** | Pas branchée en production (après la banque et le contrat). |
| **Application mobile** | Encore branchée sur **staging**. Pas de build de production. |
| **Mesure d'audience** | Umami, sans cookie, sur les pages publiques. |

---

## 2. Écarts trouvés au relevé du 21/12/2026

À corriger avant l'ouverture des demandes. Chaque correction sur la production demande ton accord.

- [x] **Sessions anonymes désactivées en production** (activées sur staging) : corrigé le 22/12/2026. Le parcours « Mon projet » sans compte en a besoin (`signInAnonymously`, ADR 0012), tout comme le dépôt d'un CV (ADR 0382).
- [x] **Mot de passe minimum : 6 caractères** en production, contre 8 sur staging : corrigé le 22/12/2026.
- [x] **Nouvelle authentification pour changer de mot de passe** : désactivée en production, activée sur staging : corrigé le 22/12/2026.
- [ ] **DocuSeal en mode test** : la production utilise la clé API du mode test, partagée avec staging. Les signatures seraient des documents de test, et leurs événements partiraient vers staging. Le mode live de l'API demande l'**offre Pro** (abonnement par utilisateur, plus 0,20 $ par document signé) : c'est une dépense à décider. Une fois l'offre prise, poser la clé live dans `DOCUSEAL_API_KEY` ; le webhook live est déjà prêt.
- [x] **`OPENROUTER_API_KEY` encore présente** en production alors que plus rien ne s'en sert (ADR 0518) : retirée le 22/12/2026.

---

## 3. Reste à faire avant l'ouverture des demandes (1er avril 2027)

### Comptes et dépenses (Toi)
- [x] **Connexion de l'administrateur** : compte actif, double authentification en place (21/12/2026).
- [ ] **Supabase Pro** pour la production (début janvier 2027) : sauvegardes quotidiennes, pas de mise en pause. D'ici là, sauvegarde manuelle (une première faite le 22/12/2026, hors dépôt).
- [x] **Stripe, compte de MENAO** : banque rattachée, identité validée, paiements et virements activés (22/12/2026).
- [x] **Stripe Connect** : inscription de la plateforme faite le 22/12/2026, ouverte en réel (contrôlé le 25/12/2026, aucun compte d'artisan encore). Modèle du code : l'artisan paie les frais, Stripe porte les pertes, tableau de bord Stripe complet (ADR 0011). Reste à vérifier l'image de marque (ADR 0215) avec le premier artisan.
- [ ] **DocuSeal Pro**, voir § 2.
- [ ] **Crédits SMS Brevo**.
- [ ] **Resend** : offre adaptée au volume (l'offre gratuite plafonne à 100 e-mails par jour et à un seul webhook).
- [ ] **Comptes de l'équipe** : Mickaël et les conseillers, avec la double authentification.

### Juridique (Toi, avec l'avocat)
- [ ] Lever les `TODO(legal)` du code (`git grep "TODO(legal)"`) : CGU, CGV artisans, confidentialité, mentions légales, rétractation, valeur de la signature électronique, description du classement (P2B), parrainage, contrat partenaire, clause d'objectifs des conseillers.
- [ ] Remplacer les versions « brouillon » des documents légaux (`LEGAL_DOCUMENT_VERSIONS` dans `packages/core/src/legal.ts`) par les versions définitives datées.
- [ ] Trancher les décisions marquées [À VALIDER] dans la spec.

### Réglages et services (Claude, avec ton accord)
- [ ] Corriger les écarts du § 2.
- [x] **Google** : application OAuth en « Production », nom et logo MENAO validés (22/12/2026). Changer le nom, le logo ou les domaines oblige à refaire valider.
- [ ] **Secrétaire** : essai d'un vrai appel en production, puis attribution du numéro au premier artisan concerné.
- [ ] **Meta Ads** : jeton d'utilisateur système (`META_ADS_TOKEN`, `META_AD_ACCOUNT_ID`) quand les campagnes reprendront.
- [ ] **SuperPDP** de production : secrets `SUPERPDP_*` après le contrat.
- [ ] **Factures reçues par e-mail** (ADR 0497) : passer `factures_email_actives` à `true` quand tu le décides.
- [ ] **Sentry** : une erreur du navigateur remonte bien, avec un e-mail d'alerte (22/12/2026), étiquetée « production » depuis #691 ; reste à vérifier une erreur côté serveur, depuis Cloudflare.
- [x] **Remboursements** : le webhook Connect de production reçoit `charge.refunded` et `charge.refund.updated` (ADR 0502, 22/12/2026).
- [ ] **Surveillance externe** de `/sante` et **test de restauration** d'une sauvegarde : voir `docs/EXPLOITATION.md`.

### Application mobile (sur ta décision)
- [ ] Variables EAS de production : `EXPO_PUBLIC_SUPABASE_URL` et `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` de la production, `EXPO_PUBLIC_SITE_URL=https://menao.fr`, `EXPO_PUBLIC_OAUTH_PROVIDERS=google,apple`.
- [ ] Builds de production iOS et Android, TestFlight et test interne Google Play.
- [ ] Fiches des stores : visuels (ADR 0097), formulaires de confidentialité, coordonnées de « commerçant » (DSA).
- [ ] Règle 10 : aucun bouton ni lien d'achat d'abonnement dans l'appli.
- [ ] Une fois publiée : `NEXT_PUBLIC_APP_STORE_URL` et `NEXT_PUBLIC_PLAY_STORE_URL` dans les variables GitHub, puis remise en ligne du site.

### Répétition générale (Ensemble)
- [ ] Parcours complet en production avec de vrais comptes de l'équipe : demande, rendez-vous, devis, signature, acompte, suivi, réception, solde, avis ; et côté artisan : inscription, documents, validation, abonnement, Connect.
- [ ] Paiements réels de petit montant, remboursés ensuite depuis le compte de l'artisan.
- [ ] Chaque e-mail, SMS et notification arrive, et ses liens ouvrent le bon écran (site et appli).
- [ ] Back-office : validation d'un dossier, ticket, litige, avec la double authentification.

---

## 4. Ouverture

- [ ] **Artisans du pilote (06)** inscrits, validés, abonnés et visibles avant l'ouverture aux clients.
- [x] **Paiements** : `PAYMENTS_OPEN` passé à `true` le 22/12/2026 (décision des dirigeants).
- [ ] **Demandes** : vérifier la date d'ouverture dans le back-office (1er avril 2027 aujourd'hui).
- [ ] **DMARC** : passer de `p=none` à `p=quarantine` après quelques semaines de rapports sans anomalie.

---

## 5. Mettre le site en ligne

Le workflow GitHub de Cloudflare ne déploie rien (pas de jeton `CLOUDFLARE_API_TOKEN` dans le dépôt). La mise en ligne se fait depuis le Mac après chaque fusion qui touche `apps/web`, `packages` ou le lockfile (environ 15 minutes) :

1. worktree détaché sur `origin/main` ;
2. variables publiques lues dans les variables GitHub (`gh variable get`) : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (production), `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_OAUTH_PROVIDERS=google,apple`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_VAPI_*` ;
3. `opennextjs-cloudflare build`, retrait des vidéos de plus de 25 Mo, `populateCache remote --cacheChunkSize 5`, puis `wrangler deploy` ;
4. contrôle avec `wrangler deployments list` et quelques pages (`/`, `/connexion`, `/pro/formules`).

**Retour en arrière** : `wrangler rollback` vers la version précédente.

Les fonctions Supabase se déploient à part (`supabase functions deploy … --project-ref ffidtbwxiyqybyfdqmkj --use-api`), et les migrations avec `supabase db push` sur le projet de production. Toujours vérifier deux fois le projet visé. Ordre : migrations, bibliothèque, fonctions, puis consigne Vapi (`scripts/vapi-publier-secretaire.mjs --outils`), car la consigne lit des variables envoyées par les fonctions.

---

## 6. Secrets de production

Secrets des fonctions (Supabase › Edge Functions › Secrets) présents au 21/12/2026 :

- **Site** : `SITE_URLS`.
- **Stripe** (clés réelles) : `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_WEBHOOK_SECRET`, `STRIPE_TAX_RATE_ID`, `STRIPE_PORTAL_CONFIGURATION_ID`.
- **DocuSeal** : `DOCUSEAL_API_KEY` (mode test, voir § 2), `DOCUSEAL_WEBHOOK_SECRET` (webhook live), `DOCUSEAL_OTP=email`.
- **E-mails** : `RESEND_API_KEY`, `RESEND_INBOUND_WEBHOOK_SECRET`. `EMAIL_FROM` est absent : c'est l'expéditeur par défaut du code qui s'applique.
- **SMS** : `BREVO_API_KEY`, `SMS_SENDER`.
- **Notifications** : `NOTIFY_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- **IA** : `ANTHROPIC_API_KEY`, `MISTRAL_API_KEY`.
- **Voix** : `VAPI_PRIVATE_KEY`, `VAPI_SERVER_SECRET`, `VAPI_SECRETARY_ASSISTANT_ID`, `VAPI_QUOTE_ASSISTANT_ID`.
- **Entreprises** : `INSEE_API_KEY`, `INSEE_API_BASE_URL`.
- **Facture électronique** : `EINVOICE_TOKEN_KEY`.

**Règle.** `supabase secrets set` ne sert jamais pour la production : la commande envoie aussi tous les
réglages `env(…)` de `supabase/config.toml` lus dans le terminal, donc ceux de staging si
`.env.staging` y est chargé. C'est arrivé le 21/12/2026 : les clés d'essai de Stripe et de Resend ont
remplacé les vraies, sans dommage (aucun client ni abonnement réel), et tout a été remis en réel le
25/12/2026. Poser une valeur par l'API de gestion (`POST /v1/projects/<ref>/secrets`), une par une, puis
comparer les empreintes de **tous** les secrets avant et après (`GET /v1/projects/<ref>/secrets`).

Absents, et pourquoi :
- `EXPO_ACCESS_TOKEN` : facultatif.
- `META_ADS_TOKEN` et `META_AD_ACCOUNT_ID` : campagnes coupées.
- `SUPERPDP_*` : après le contrat.
- `RESEND_INBOUND_API_KEY` : `RESEND_API_KEY` sert à la place.

---

## 7. Après l'ouverture

- **Surveiller** : Sentry, journaux Supabase, webhooks Stripe en échec (`/admin`), rebonds Resend, notifications en échec dans la base.
- **Coûts** : Cloudflare, Supabase, Resend, Brevo, Stripe, DocuSeal, Vapi et l'IA.
- **Staging** : retirer les données de démonstration qui ne servent plus (`supabase/scripts/*-cleanup.sql`).

### Échéances
- **15/04/2027** : refaire le secret client Apple de **staging** (`scripts/apple-client-secret.mjs`).
- **19/06/2027** : refaire le secret client Apple de **production** (clé `9ZP8KP5J37`, Services ID `fr.menao.web`).
- Chaque année : abonnement Apple Developer.
- Attestations des artisans : relances gérées par l'application (F-51).
