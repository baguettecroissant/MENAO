# ADR 0474 — Essais et pilotes de la secrétaire, lot 5 (F-278)

Date : 12/12/2026 · Statut : accepté

## Contexte

Les lots 1 à 4 (ADR 0470 à 0473) mettent la secrétaire sur la ligne de l'artisan : numéros,
« Brancher ma ligne », fiche d'appel, urgences, SMS et démarchage. Aucun numéro réel ni clé Vapi
privée n'existe encore. Avant d'ouvrir le service, il faut pouvoir tester la conversation sans
téléphone, savoir quels vrais appels passer quand le numéro existera, et suivre les premiers
artisans pilotes depuis le back-office.

## Décisions

1. **Banc d'essai simulé** (`supabase/functions/voice-assistant/eval/`, sur le modèle de
   `pro-assistant/eval`) : 40 appels types fictifs (`cases.json`, 14 catégories : message,
   rendez-vous, urgence, fausse urgence, démarchage, client reconnu, horaires, réglages, prix,
   hors métier ou zone, comportement, numéros, sécurité, suivi).
   - La secrétaire simulée reçoit **exactement** ce que reçoit l'assistante de Vapi : les blocs
     « Premier message » et « Consigne » de `docs/vapi/consigne-secretaire-artisan.md` (même
     lecture que `scripts/vapi-publier-secretaire.mjs`), les variables construites par
     `secretaryCallSetup` (`_shared/secretary.ts`, qui prend désormais un `now` facultatif pour
     les cas « fermé » et « congés »), remplacées comme le fait Vapi, et les outils de
     `voiceToolDefinitions()` en JSON schema, plus `transferCall` et `endCall`.
   - Le client est joué par un second modèle avec un persona par cas ; les outils sont simulés
     (mêmes contrôles et mêmes phrases que `index.ts`, créneaux calculés par
     `nextArtisanSlots`, transfert « abouti » ou « sans réponse » selon le cas). Tour par tour
     jusqu'à `endCall`, au raccroché du client ou à 14 tours.
   - Attentes vérifiables par cas : outils attendus (et arguments clés) ou interdits,
     expressions attendues ou interdites, nombre de tours ; dans tous les cas, aucun prix, aucune
     heure de rappel promise, pas de « je suis une IA » non demandé. Critère facultatif noté par
     un juge (oui/non + raison). Écarts de forme (chiffres écrits en chiffres, « Monsieur »,
     MENAO cité) signalés sans faire échouer le cas.
   - Modèles (OpenRouter, comme les autres évaluations) : secrétaire = modèle des réglages de
     l'assistante lu dans la consigne (« Claude Haiku 5.5 » → `anthropic/claude-haiku-5.5`),
     `--modele` pour en comparer un autre ; client Haiku 5.5 ; juge Sonnet 5.5 (`--sans-juge`).
   - `--estimation` et `--apercu` n'appellent aucun modèle (seul le tarif public d'OpenRouter
     est lu) ; une passe payante demande l'accord du responsable, avec `--plafond` en dollars.
     Rapport : réussite par catégorie, coût réel, temps de réponse, durée.
   - Limites connues : texte seulement (ni reconnaissance vocale, ni latence de la voix, ni
     interruptions) ; le premier message est précédé d'un tour « décroché » (l'API veut un
     premier message de l'appelant) ; descriptions de `transferCall` et `endCall` proches de
     celles de Vapi, pas identiques.
2. **Protocole des vrais appels** (`docs/vapi/essais-secretaire.md`) : grille de 40 appels
   (ligne et renvoi `**004` / `**21` pour Orange, SFR, Bouygues et Free, vérification de ligne,
   `forwardedFrom`, transferts abouti et manqué avec `endedReason`, anti-boucle de 90 s, SMS au
   client et d'urgence, démarchage à 0 s, fiche d'appel et résumé), seuils pour passer d'une étape
   à l'autre, puis pilote à 3 artisans pendant 2 semaines avec critères d'entrée, indicateurs et
   critères de sortie.
3. **Rubrique « Secrétaire » du back-office** (`/admin/secretaire`, section Artisans, admin et
   support) : par artisan qui a une ligne de secrétaire (ligne renvoyée, numéro dédié actif ou
   vrai appel reçu sur 30 jours), la ligne (branchée, mode, date de vérification, pause) et des
   compteurs : appels sur 7 et 30 jours, issues, transferts aboutis ou manqués (30 jours, durée de
   conservation des transferts), SMS envoyés ou en échec du mois, démarchages écartés, minutes du
   mois. Lue par `admin_secretary_pilots()` (security definer, `search_path` vide,
   `app.require_staff()`), qui ne rend **que des nombres et des états** : ni numéro, ni nom
   d'appelant, ni résumé, ni conversation (règle 11). Aucune table nouvelle. Test pgTAP
   `224_secretaire_suivi_pilotes` (artisan, particulier, admin sans double authentification
   refusés ; support et admin autorisés).

## Conséquences

- Avant chaque changement de consigne : rejouer le banc d'essai (estimation d'abord), puis
  republier la consigne.
- Quand le numéro existera : dérouler la grille, reporter `forwardedFrom` par opérateur dans
  l'ADR 0470 et `endedReason` dans l'ADR 0473 s'ils diffèrent de ce qui est attendu.
- Déployer la migration ; aucune fonction à redéployer pour la rubrique du back-office.

- 11/12/2026 : consigne revue après le banc (enregistrer dès nom + besoin + numéro, avant la
  relecture ; numéro dicté passé en toutes lettres et converti par `spokenPhoneToE164`) et banc
  corrigé (dernier tour après un « au revoir », juge informé du contexte) : 14/40 → 37/40 puis
  34/40 en confirmation, 1,55 $ (résultats dans `docs/vapi/essais-secretaire.md`).
- 12/12/2026 : premiers vrais appels sur staging, corrections F-279 (ADR 0475) : SMS annoncé
  seulement s'il est parti, nom prononcé, numéro relu en paires, fermeture dite dès la première
  phrase ; banc porté à 44 cas (catégorie « vrais-appels »), passe complète 39/44, 0,15 $.

## Points ouverts

- `TODO(legal)` : information de l'appelant (annonce IA, AI Act article 50) et accord écrit des
  artisans pilotes, à valider par l'avocat avant le premier pilote.
- Les cibles du pilote (part des appels sans suite, satisfaction) sont des propositions à
  confirmer par le responsable.
