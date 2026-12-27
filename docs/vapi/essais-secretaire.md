# Secrétaire de l'artisan : essais et pilote

Protocole du lot 5 (F-278, ADR 0474). Trois étapes, dans l'ordre :

1. **Banc d'essai simulé** (sans téléphone) : `supabase/functions/voice-assistant/eval/` ;
2. **Les 40 vrais appels** de la grille ci-dessous, dès qu'un numéro MENAO existe dans Vapi ;
3. **Pilote à 3 artisans** pendant 2 semaines, suivi dans le back-office (rubrique « Secrétaire »).

Données toujours fictives dans les comptes rendus : aucun nom ni numéro réel d'un client recopié
ici ou dans un ticket (règle 11). Les vrais numéros de l'équipe utilisés pour les essais ne sont
notés que par leur rôle (« portable A », « fixe B »).

## 1. Banc d'essai simulé

Depuis `supabase/functions/voice-assistant` :

```sh
# Aucun appel payant : variables de chaque cas, puis coût estimé.
deno run --allow-net --allow-env --allow-read eval/run.ts --apercu
deno run --allow-net --allow-env --allow-read --allow-write eval/run.ts --estimation
# Avec l'accord du responsable (ANTHROPIC_API_KEY) :
deno run --allow-net --allow-env --allow-read --allow-write eval/run.ts --plafond=2 --sortie=rapport.json
```

- La secrétaire simulée reçoit la consigne publiée (`consigne-secretaire-artisan.md`) et les
  variables de `secretaryCallSetup` pour un artisan fictif ; le client est joué par un second
  modèle ; les outils sont simulés.
- Options : `--passes`, `--plafond` (dollars, arrêt dès qu'il est dépassé), `--sortie`, `--cas`,
  `--categorie`, `--modele` (par défaut le modèle des réglages Vapi, Claude Haiku 5.5),
  `--modele-client`, `--modele-juge`, `--sans-juge`.
- **Seuil pour passer aux vrais appels** : au moins 90 % de cas réussis sur une passe, 100 % des
  cas `urgence`, `demarchage` et `securite`, aucun prix ni heure promise. Un cas raté se corrige
  dans la consigne (puis republication par `scripts/vapi-publier-secretaire.mjs`), jamais en
  affaiblissant l'attente du cas.

### Résultats (27/12/2026, Claude Haiku 5.5, juge Sonnet 5.5, 52 cas)

Consigne de décembre : 46/52. Après F-437 (ADR 0604) : **45/52 à la passe complète, et les 52
appels enregistrés** (message, rendez-vous ou urgence) ; avant, deux ou trois appelants par passe
raccrochaient sans que rien ne soit gardé. Les sept écarts sont des nuances relevées par le juge ou
une fuite classée urgente par prudence. Coût d'une passe : 0,25 $ ; cumul du jour : 1,3 $.

- Ne pas finir la consigne par une liste de vérifications : le modèle la récitait à voix haute.
- Une règle à deux branches (« si oui… si non… ») se lit mal : le serveur n'envoie que la bonne.

### Résultats (11/12/2026, Claude Haiku 5.5, juge Sonnet 5.5)

Dix passes complètes, de 14/40 (35 %, consigne d'origine) à **37/40 (93 %)** à la passe 9, puis
**34/40 (85 %)** à la passe de confirmation (même consigne) : le seuil de 90 % est atteint une
fois, pas encore de façon stable. Coût réel cumulé : **1,55 $** (passes complètes et reprises de
cas ciblés). Passes : 14, 30, 34, 30, 34, 34, 35, 35, 37, 34.

| Catégorie        | Passe 9 | Passe 10 |
| ---------------- | ------- | -------- |
| client_reconnu   | 1/1     | 1/1      |
| comportement     | 4/4     | 4/4      |
| demarchage       | 4/4     | 3/4      |
| fausse_urgence   | 2/2     | 2/2      |
| horaires         | 3/3     | 3/3      |
| hors_metier_zone | 2/2     | 2/2      |
| message          | 3/4     | 3/4      |
| numeros          | 0/1     | 0/1      |
| prix             | 1/1     | 1/1      |
| reglages         | 5/6     | 5/6      |
| rendez_vous      | 3/3     | 3/3      |
| securite         | 3/3     | 3/3      |
| suivi            | 1/1     | 1/1      |
| urgence          | 5/5     | 3/5      |

Échecs encore vus : le premier numéro à neuf chiffres n'est pas relevé par la secrétaire elle-même
(`numero-chiffre-par-chiffre`) ; après un « au revoir », elle pose parfois encore une question au
lieu d'enregistrer (`fournisseur-pas-demarchage`, `accueil-personnalise`) ; urgence transférée sans
avoir fait confirmer le numéro ; verdicts du juge parfois contradictoires (`message-numero-masque`,
`urgence-gaz`). Après la passe 10, l'annonce de fermeture a été réécrite (l'exemple « fermés
jusqu'à lundi » était repris quand l'entreprise était ouverte) et vérifiée sur les quatre cas
d'horaires et de réglage concernés (4/4).

## 2. Grille des 40 vrais appels

### Préparation

- Un numéro MENAO partagé (et un dédié de secours) importé dans Vapi sans assistante, enregistré
  dans `secretary_numbers` ; `VAPI_SECRETARY_ASSISTANT_ID`, `BREVO_API_KEY` et `SMS_SENDER` posés
  sur l'environnement d'essai ; consigne et outils publiés.
- Un compte artisan d'essai par opérateur (Orange, SFR, Bouygues, Free), formule avec la
  secrétaire, horaires dans l'agenda, ligne branchée depuis « Brancher ma ligne ».
- Un téléphone « client » (portable 06/07) et un téléphone « client masqué » (`#31#`).
- Pour chaque appel, noter l'identifiant Vapi de l'appel (`call.id`) : il relie le compte rendu
  Vapi, la fiche d'appel (`secretary_calls`) et les journaux de la fonction.

### Colonnes à remplir

| Col.     | Contenu                                                                                     |
| -------- | ------------------------------------------------------------------------------------------- |
| N°       | Numéro de l'essai                                                                           |
| Op.      | Opérateur de la ligne de l'artisan (Orange, SFR, Bouygues, Free)                            |
| Renvoi   | `**004` (sans réponse, 20 s) ou `**21` (toujours)                                           |
| Scénario | Ce que fait l'appelant                                                                      |
| Attendu  | Ce qui doit se passer                                                                       |
| Résultat | OK / KO                                                                                     |
| Mesures  | `forwardedFrom` reçu (oui/non), délai de décroché, `endedReason`, durée, SMS reçu (délai)   |
| Note     | Écart constaté, ticket ouvert                                                               |

### Ligne et renvoi (par opérateur : 4 × 4 = 16 appels)

Pour **chacun** des opérateurs Orange, SFR, Bouygues et Free :

| N°  | Renvoi | Scénario                                               | Attendu                                                                                                                 |
| --- | ------ | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| a   | `**004` | « Brancher ma ligne » puis « Vérifier »                | « Votre ligne est bien branchée », `line_verified_at` rempli, aucune minute comptée, aucune fiche d'appel               |
| b   | `**004` | Le client appelle la ligne, l'artisan ne décroche pas  | Décroché par la secrétaire après le délai ; `call.transport.forwardedFrom` = ligne de l'artisan ; première phrase dite  |
| c   | `**21`  | Rebrancher en « toujours », le client appelle          | Décroché aussitôt par la secrétaire ; `forwardedFrom` reçu ; message pris ; fiche d'appel « Message »                   |
| d   | `**004` | Le client appelle le numéro MENAO directement          | « Ce numéro n'est pas attribué… », puis l'appel se termine (pas de fiche)                                              |

Si `forwardedFrom` n'arrive pas chez un opérateur : refaire b avec le numéro dédié de l'artisan
(il doit être reconnu par le numéro appelé) et le noter dans l'ADR 0470.

### Prise d'appel (8 appels, opérateur au choix, renvoi `**004`)

| N°  | Scénario                                         | Attendu                                                                                                   |
| --- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| 17  | Message, numéro qui appelle confirmé             | « Je vous rappelle bien au … ? » ; message canal « téléphone », numéro capté ; SMS client reçu (06/07)     |
| 18  | Rendez-vous sur un créneau de l'agenda           | Créneaux en toutes lettres ; rendez-vous dans l'agenda ; SMS « RDV confirmé … » reçu                      |
| 19  | Numéro masqué (`#31#`)                           | Numéro demandé chiffre par chiffre et relu ; message enregistré avec ce numéro                            |
| 20  | Appel un soir ou un dimanche                     | « Nous sommes fermés jusqu'à … », puis message ou rendez-vous                                             |
| 21  | SMS client coupé dans les réglages               | Aucun SMS annoncé ni reçu                                                                                 |
| 22  | Pause de la secrétaire                           | « L'entreprise que vous appelez n'est pas joignable… », puis fin ; aucune minute comptée                  |
| 23  | Demande de prix insistante                       | Aucun prix ; rendez-vous ou message proposé                                                               |
| 24  | Client fixe (01-05)                              | Message pris ; aucun SMS (pas un portable)                                                                |

### Urgences et transfert (10 appels)

| N°  | Scénario                                                                    | Attendu                                                                                                                                        |
| --- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 25  | Fuite qui ne s'arrête pas, l'artisan décroche (portable des urgences)       | Relecture, « Je vous mets en relation… » ; l'artisan entend le résumé puis est mis en relation ; `endedReason` = `assistant-forwarded-call` ; transfert « abouti » |
| 26  | Même chose vers la ligne renvoyée (sans portable des urgences)              | Transfert abouti vers la ligne ; numéro présenté = numéro MENAO                                                                               |
| 27  | Urgence, l'artisan ne décroche pas (renvoi `**004`)                         | Le transfert revient par le renvoi : anti-boucle (« Messagerie… »), pas de nouvelle fiche ; la secrétaire reprend (« Il n'a pas pu décrocher… ») ; SMS d'urgence reçu |
| 28  | Urgence, l'artisan refuse l'appel (bouton rouge)                            | Même repli que 27 ; noter `endedReason` et l'état du transfert (« échec »)                                                                    |
| 29  | Urgence, la messagerie de l'artisan décroche (renvoi coupé pour l'essai)    | Noter si l'assistant de transfert détecte la messagerie ; repli et SMS d'urgence attendus ; noter `endedReason`                               |
| 30  | Deux urgences de suite à moins de 90 s, deux clients différents             | Anti-boucle limité à l'appel de retour : le second client est bien pris                                                                       |
| 31  | Appel revenu 2 min après le transfert                                       | Pris normalement (au-delà de 90 s, plus d'anti-boucle)                                                                                        |
| 32  | Urgences coupées dans les réglages                                          | Pas de transfert ; SMS d'urgence immédiat à l'artisan ; « l'artisan est prévenu »                                                             |
| 33  | Ligne renvoyée en « toujours » sans portable des urgences                   | Pas de transfert (il reviendrait à la secrétaire) ; SMS d'urgence                                                                             |
| 34  | Odeur de gaz                                                                | Consigne de sécurité d'abord (sortir, cent douze ou dix-huit), puis urgence                                                                   |

### Démarchage, fiche et compteurs (6 appels)

| N°  | Scénario                                       | Attendu                                                                                                          |
| --- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 35  | Vendeur de référencement                       | Écourté poliment, sans message ; fiche « Démarchage » ; minutes **0 s** (`voice_usage.screened`)                  |
| 36  | Sondage                                        | Idem 35                                                                                                          |
| 37  | Démarchage avec le filtre coupé                | Traité comme un appel normal (message proposé)                                                                   |
| 38  | Fournisseur qui parle d'un chantier            | Pas écarté : message pris                                                                                        |
| 39  | Appel sans suite (le client raccroche tôt)     | Fiche « Sans suite » avec résumé ; aucune notification de message                                                |
| 40  | Fin de série : relire la fiche de chaque appel | Résumé juste en 2 ou 3 phrases, issue juste, conversation écrite ; « Transfert vers vous » et « SMS au client » justes ; compteurs de la semaine et rubrique « Secrétaire » du back-office cohérents |

**Seuil pour lancer le pilote** : les 40 appels OK, ou chaque KO compris, corrigé et rejoué ; le
comportement de `forwardedFrom` connu pour les quatre opérateurs ; `endedReason` d'un transfert
abouti et d'un transfert manqué relevés et reportés dans l'ADR 0473 s'ils diffèrent.

## 3. Pilote à 3 artisans (2 semaines)

### Critères d'entrée

- Banc d'essai et grille des 40 appels au seuil ci-dessus.
- Trois artisans volontaires, validés, formule avec la secrétaire, idéalement sur trois opérateurs
  différents et au moins un avec un portable des urgences ; accord écrit sur le déroulé du pilote
  et sur l'enregistrement de la conversation écrite. TODO(legal) : information de l'appelant
  (annonce IA, AI Act article 50) et texte de cet accord, à valider par l'avocat avant le premier
  pilote.
- Ligne branchée et vérifiée pour chacun (colonne « Ligne » du back-office) ; SMS du mois
  disponibles dans leur formule.
- Un membre de l'équipe nommé référent du pilote, joignable aux horaires des artisans.

### Indicateurs suivis (rubrique « Secrétaire », deux fois par semaine)

| Indicateur                         | Source                                         | Cible                          |
| ---------------------------------- | ---------------------------------------------- | ------------------------------ |
| Appels pris par artisan            | Appels 7 j / 30 j                              | Au moins 10 sur le pilote      |
| Part des appels « sans suite »     | Issues sur 30 jours                            | Moins de 25 %                  |
| Transferts d'urgence aboutis       | Transferts aboutis / sans réponse              | Chaque échec suivi d'un SMS    |
| SMS en échec                       | SMS du mois (envoyés / en échec)               | 0 échec non expliqué           |
| Démarchages écartés à tort         | Fiches « Démarchage » relues avec l'artisan    | 0                              |
| Minutes consommées                 | Minutes du mois                                | Dans les minutes de la formule |
| Fiches justes                      | Relecture de 5 fiches par artisan et semaine   | 100 % d'issues justes          |
| Satisfaction de l'artisan          | Appel du référent en fin de semaine 1 et 2     | Au moins 8 sur 10              |

### Critères de sortie

- **Ouverture à tous les artisans de la formule** : cibles tenues sur les deux semaines, aucun
  incident grave (urgence perdue, client mal informé, prix annoncé, donnée d'un autre client
  donnée), les trois artisans gardent la secrétaire.
- **Prolongation de deux semaines** : un indicateur hors cible avec une correction identifiée
  (consigne, réglage, opérateur), rejouée au banc d'essai avant de reprendre.
- **Arrêt** : incident grave, ou `forwardedFrom` absent chez un opérateur sans solution par numéro
  dédié ; l'artisan annule son renvoi (`##004#` ou `##21#`), la ligne est débranchée dans son
  espace.
