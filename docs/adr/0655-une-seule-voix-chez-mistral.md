# 0655 — Une seule voix, au téléphone et dans l'espace

- Date : 2026-12-31
- Statut : acceptée ; remplace l'ADR 0615 et le choix de voix de l'ADR 0646
- Fonctionnalité : F-494 (suite de F-273, F-453 et F-485)

## Contexte

L'assistant de l'artisan est une seule personne (ADR 0623), mais il avait deux voix : ElevenLabs au
téléphone, la voix robotique de l'appareil dans l'espace. La direction veut la même partout, et une
voix comprise dans les formules à partir de Premium.

## Décision

- **Quatre voix de Mistral** (Voxtral TTS), écoutées et retenues par la direction : Marie, Manon (par
  défaut), Julien et Baptiste. Le compte et la clé sont ceux de la dictée : aucun prestataire de plus.
  Le modèle se change par `AI_SPEECH_MODEL`.
- **Les clés en base ne changent pas** (`claire`, `lucie`, `marcel`, `alexandre`) : le choix déjà fait
  par un artisan reste, à genre et rang égaux.
- **Au téléphone**, Vapi demande chaque phrase à `voice-speech`, qui la fait dire par Mistral et relaie le
  son à mesure. Sans réponse, l'appel continue avec une voix d'ElevenLabs du même genre.
- **Dans l'espace**, `assistant-speech` dit la réponse avec la voix choisie. Site : son au fil de l'eau ;
  application : un fichier par morceau de réponse, `expo-speech` disparaît.
- **Minutes à part** : 0 en Base, 200 en Premium, 500 en Ultimate par mois (`assistante_minutes`). Parler
  à son assistante n'entame pas les minutes qui servent à répondre aux clients. Base garde la dictée et
  les réponses écrites.

## Garde-fous

- `voice-speech` n'accepte que le secret partagé de Vapi ou une adresse signée par le serveur : la voix
  et l'heure de fin de l'appel, rien d'autre. Lors d'un appel d'essai, l'adresse passe par le navigateur ;
  elle ne contient aucun secret.
- Le compteur est tenu par le serveur, dans une table que l'artisan lit sans pouvoir l'écrire.
- Minutes épuisées ou panne : la réponse reste à l'écran, la conversation se met en pause et le dit.
- Texte et son ne sont ni gardés ni journalisés ; seule la durée l'est.
- Application : aucun prix, aucune formule à acheter (règle 10).

## Conséquences

- Migration `20270221090000`, essai pgTAP 311.
- Le temps compté est estimé d'après la longueur du texte (18 caractères par seconde, mesuré) : le son
  part au fil de l'eau, sa durée n'est connue qu'à la fin.
- Voxtral TTS est en préversion chez Mistral : le secours d'ElevenLabs reste en place.
- Vapi garde la voix de secours jusqu'à la fin de l'appel. Une seule demande perdue en route changeait
  donc de voix en pleine phrase (vu une fois sur une quinzaine d'appels d'essai) : le premier secours
  est la même voix, ElevenLabs ne vient qu'après un second échec.
- `TODO(legal)` : la page de confidentialité cite Mistral pour la transcription seulement ; la voix est à
  ajouter par le cabinet.
