# ADR 0424 — Relevé automatique des dépenses chez Meta

- Statut : accepté le 02/12/2026 (« go pour l'étape 1 »). Suite de la tour de contrôle (ADR 0420).
- Fonctionnalité : F-225.

## Contexte

La tour de contrôle calcule le coût réel d'une demande et le budget conseillé de chaque case à
partir de la dépense de chaque campagne. Cette dépense était saisie à la main, chaque jour, campagne
par campagne : avec une campagne par métier et par secteur, la saisie devient le point faible de
tout le pilotage (oubli, erreur, retard).

Meta donne ces chiffres par son API Marketing. Deux étapes sont possibles : lire (dépense, clics),
puis piloter (budget, pause). Seule la première est décidée ici.

## Décision

1. **Lecture seule.** L'Edge Function `ads-sync` lit deux listes du compte publicitaire : ses
   campagnes (`id`, `name`) et la dépense par campagne et par jour sur les 7 derniers jours
   (`insights`, `level=campaign`, `time_increment=1`). Rien n'est jamais écrit chez Meta ; le jeton
   n'a que la permission `ads_read`.
2. **Secrets côté serveur** (règle 1) : `META_ADS_TOKEN` (jeton d'un utilisateur système de Meta
   Business), `META_AD_ACCOUNT_ID` ; facultatifs : `META_APP_SECRET` (preuve du secret
   d'application) et `META_API_VERSION` (v26.0 par défaut). Le jeton passe dans l'en-tête
   `Authorization`, jamais dans l'adresse. Sans jeton, l'état « pas encore branché » est enregistré.
3. **Rattachement d'une campagne Meta à une campagne de la tour** (`ad_campaigns.regie_id`) :
   - à la main, par l'identifiant de la campagne chez Meta (`admin_set_ad_campaign_regie`,
     admin en double authentification, journalisé) ;
   - tout seul, quand le nom de la campagne chez Meta contient le code du lien
     (« Demandes – Plombier – Nice · meta-plombier-nice ») : le code le plus long l'emporte,
     jamais un morceau d'un code plus long (`linkAdCampaigns`, packages/core).
   Une campagne Meta n'alimente qu'une campagne de la tour. Les campagnes de Meta restées sans
   campagne ici sont listées dans la tour (20 au plus, celles qui dépensent d'abord).
4. **Enregistrement par la clé serveur seulement** (`record_ad_sync`) : le relevé remplace la
   saisie du jour (`ad_campaign_days.source` = `meta`), ignore un jour à venir, un montant hors
   bornes et toute campagne non rattachée. Montants convertis en centimes sans passer par un
   flottant (`networkAmountToCents`).
5. **État du relevé** (`ad_sync_state`, lecture par les admins) : statut, code court de l'échec
   (`meta:190`, `http:502`, `devise`), dernière tentative, dernier relevé réussi. Un échec ne touche
   ni aux dépenses ni à la date du dernier relevé réussi ; la tour explique la famille de l'échec
   (jeton, permission, compte, limite, devise, indisponible). Un compte qui n'est pas en euros
   n'est pas relevé.
6. **Cadence** : toutes les trois heures (`app.request_ad_sync`, pg_cron + pg_net, secret partagé
   de `notify`), seulement s'il existe une campagne Meta non terminée ; et à la demande, bouton
   « Relever maintenant » (admin en session aal2, 12 par heure).
7. **Dans la tour** : une campagne rattachée dont le relevé réussit est « relevée chez Meta » ; elle
   sort de la saisie des dépenses et l'action « saisir la dépense de la veille » ne lui est plus
   proposée. Si le relevé échoue, la saisie à la main revient.

## Conséquences

- À faire une fois par l'équipe, hors du code : créer l'application et l'utilisateur système dans
  Meta Business, lui donner le compte publicitaire en lecture, poser les secrets dans Supabase.
- Les journaux ne contiennent ni jeton ni message de Meta, seulement un code court.
- L'accès « standard » de l'API suffit : le compte publicitaire est celui de MENAO.
- Étape 2, non décidée : régler le budget et mettre en pause depuis la tour (permission
  `ads_management`, donc un risque de dépense : accord explicite avant tout).
- Google Ads : même schéma possible plus tard (`regie` de `ad_sync_state`, `source` des dépenses).
