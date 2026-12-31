# 0656 — Une conversation sans blanc, et un visage par voix

- Date : 2026-12-31
- Statut : acceptée ; complète les ADR 0646 et 0655. Écoute en direct et fin de phrase remplacées par l'ADR 0657
- Fonctionnalité : F-495

## Contexte

Il parle, se tait, et l'assistante attend : il doit toucher son portrait pour qu'elle réponde. Deux
causes, mesurées :

1. La fin de phrase demandait 1,4 s de silence parfait. Un clic de clavier, un souffle ou un micro qui
   monte tout seul son volume remettait le compte à zéro : elle n'arrivait jamais au bout.
2. Tout s'enchaînait : enregistrement, transcription, lecture du compte, réponse entière, voix. Environ
   sept secondes de blanc, le double à la première question.

## Décision

- **Écoute en direct** (`packages/core/src/live-ear.ts`) : la phrase s'écrit pendant qu'il parle, chez
  Mistral (`voxtral-mini-transcribe-realtime-3`), déjà notre fournisseur de voix. L'écran s'y relie
  directement avec un jeton à usage unique, valable quinze minutes, rendu par `assistant-speech` après
  contrôle des droits, des minutes et du plafond horaire. La clé ne quitte pas le serveur.
- **Fin de phrase d'après le sens** (`silenceNeeded`) : une phrase finie n'attend qu'une demi-seconde ;
  « un devis pour… », « euh » ou « Bonjour Manon » laissent le temps de la suite.
- **Réponse dite à mesure** : en conversation, la réponse se lit au fil de l'eau et chaque phrase finie
  part à la voix. Mêmes garde-fous qu'avant : jamais pendant une étape inachevée, jamais un montant dont
  la source est inconnue. Une réponse reprise en route se redit en entier.
- **Petits mots enregistrés** (« Alors… », « Voyons ça… »), huit par voix, joués aussitôt pendant
  qu'elle cherche ; rien après un simple « oui » ou « bonjour ».
- **Attentes supprimées** : la consigne est mise en mémoire chez Anthropic à l'ouverture de la
  conversation (`max_tokens: 0`), le compte se lit pendant que la question s'enregistre, et les
  fonctions de la voix tournent toujours dans la région de la base (`nearBase`) : depuis l'outre-mer ou
  l'étranger, un appel sur deux partait à Singapour.
- **Secours** : liaison refusée, perdue ou muette, la phrase est enregistrée puis transcrite comme avant,
  avec une détection du silence qui ignore les bruits brefs et suit la force de sa voix.
- Sur ordinateur, le micro reste ouvert d'une phrase à l'autre, sans rien envoyer entre deux. Sur
  téléphone il se rend à chaque phrase : l'iPhone baisse la voix tant qu'il est ouvert.
- **Un visage par voix** : Marie, Manon, Julien et Baptiste ont chacun leur portrait, partout.

## Conséquences

- Coût de l'écoute : 0,008 $ la minute au lieu de 0,003 $, soit 1,60 $ au plus pour 200 minutes.
- `AI_LISTEN_LIVE=non` coupe l'écoute en direct sans republier le site ; l'enregistrement reprend.
- La politique de sécurité du site autorise `wss://api.mistral.ai`.
- L'application du téléphone en profite à sa prochaine version ; les anciennes continuent sans changement.
