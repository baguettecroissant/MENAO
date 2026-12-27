# ADR 0590 : L'assistante personnelle de l'artisan (F-422)

- Statut : accepté
- Date : 2026-12-27

## Contexte

L'artisan a une secrétaire au téléphone (ADR 0218 et suivants) et un assistant écrit sur la page
« Aide et support » (ADR 0236), qui explique l'espace sans rien y faire. Sur un chantier, il n'a ni
le temps ni les mains pour chercher un écran : il veut dire « bloque-moi jeudi après-midi »,
« préviens Mme Martin que j'arrive en retard », « qui me doit de l'argent ? », et que ce soit fait.

## Décision

**Une assistante, partout.** Une sonnette de comptoir en bas à droite de chaque page de l'espace
(⌘K au clavier ; dans l'en-tête quand une conversation est ouverte sur téléphone). Elle s'appelle
Manon, comme la secrétaire : une seule personne pour l'artisan, au téléphone et à l'écrit. La
discussion vit dans la coque de l'espace : changer de page ou fermer le panneau n'arrête rien, une
page rechargée retrouve la réponse en cours. Une demande faite pendant qu'elle travaille attend et
part ensuite.

Elle est posée à côté des écrans, jamais autour : son état ne passe par aucun contexte. Un contexte
qui change pendant qu'une page arrive encore oblige React à la redessiner en entier (vu en bout en
bout : deux copies de la page un instant).

**Elle voit ce que voit la personne, rien de plus.** La fonction `artisan-agent` lit avec le jeton de
l'utilisateur : la RLS et les droits de l'équipe (ADR 0466) s'appliquent. Un ouvrier n'a ni montants
ni demandes, un chef d'équipe pas l'argent. La discussion, les rappels et la mémoire sont propres à
chaque personne : le patron ne lit pas ceux de son équipe.

**Trois sortes de gestes** (`packages/core/src/space-agent-actions.ts`) :

1. dans l'espace et réversibles (créneau, absence, note, rappel, dictée de devis, pause…) : faits
   aussitôt, avec « Annuler » ;
2. ce qui part chez un client, engage l'entreprise ou ne se défait pas (message, créneaux proposés,
   rendez-vous, refus, relance, fin de travaux, réponse à un avis, nouveau chantier, consigne donnée à
   la secrétaire) : préparés sur une carte, confirmés d'un toucher ou d'un « oui, vas-y » ; le texte
   d'un message se corrige avant, et la correction vaut quelle que soit la façon de confirmer ;
3. jamais par elle : envoyer ou signer un devis, facturer, encaisser, rembourser, annuler un
   chantier, changer de formule. Elle ouvre l'écran.

Le modèle ne fait que **demander** un geste. Le cœur le vérifie et le rédige, la base l'enregistre
(`assistant_actions`), et `assistant_run_action` l'exécute par les fonctions métier existantes, avec
les droits de la personne : `transition_chantier()` et les journaux restent le seul chemin.

**Le modèle ne décide pas de l'accord.** Un « oui » compte si la phrase entière de l'artisan est un
accord (« tu peux me dire… » n'en est pas un), et seulement pour les gestes de la toute dernière
réponse, moins de deux heures après ; l'assistante ne propose jamais « oui » en suggestion. Mettre les
demandes ou la secrétaire en pause, poser une absence ou retenir une habitude ne se fait d'office que
si les mots de l'artisan le demandent : sinon le geste attend sur une carte. Une consigne glissée dans
le message d'un client ne suffit donc jamais à agir. Un refus de la base est toujours redit au modèle
avant sa réponse, et « annulé » ne s'annonce que si la base l'a fait. Un texte corrigé par l'artisan
après coup ne revient pas à l'ancien.

**Un client de l'entreprise n'est pas sur MENAO** : son message est un SMS prêt, envoyé par le
téléphone de l'artisan (ou copié sur ordinateur). MENAO n'écrit pas à sa place, et la carte d'une
visite déplacée ou annulée dit que la personne n'est pas prévenue.

**Réponse en flux** : étapes (« Je regarde votre agenda… »), cartes, puis texte. Le modèle est réglable
(`AI_AGENT_MODEL`), le guide et la consigne sont en cache. Quota : 600 questions par mois et par
personne (`assistante_questions_mois`), une réponse à la fois ; un échec ne compte pas, effacer la
discussion ne remet pas le compteur à zéro (`assistant_usage`).

**Données** : quatre tables en lecture seule pour l'utilisateur (`assistant_messages`,
`assistant_actions`, `assistant_reminders`, `assistant_notes`), écrites par des fonctions. Discussion
effacée après 90 jours, d'un toucher, ou au départ d'un membre de l'équipe ; un membre suspendu ne la
lit plus. `ai_runs` ne garde que des métriques. Les textes des clients
sont présentés au modèle comme des données, jamais comme des consignes.

**Rappels** : une tâche toutes les cinq minutes crée la notification `assistante_rappel`.

L'ancienne fonction `artisan-assistant` reste pour l'application installée et pour les bases qui
n'ont pas encore la migration : l'écran cache alors la sonnette et la page Aide garde l'assistant
d'avant.

## Conséquences

- Migrations avant fonctions : `20270122090000`, `20270122100000`, puis `artisan-agent` et `notify`.
- Essais avec un modèle simulé (`e2e/assistante.spec.ts`, `282_assistante.test.sql`,
  `space-agent.test.ts`) : le vrai modèle reste à évaluer avant de l'ouvrir aux artisans.
- Un nouvel écran ou une rubrique déplacée se met à jour dans `artisan-assistant/guide.ts`, lu par
  les deux assistants. Le guide dit maintenant que l'argent est réservé au patron (ADR 0466) et décrit
  la rubrique Secrétaire, la bibliothèque et les appels d'offres.
- L'application aura la même assistante dans une version à venir.
