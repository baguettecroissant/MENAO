# 0611 — Dictée de l'application sur iPhone (F-449)

Date : 28/12/2026 · Statut : acceptée

## Contexte

Dans l'application iPhone, le bouton bleu de Manon semblait mort : l'écran restait à « Je vous
écoute… 0 s », sans mouvement. Reproduit sur iPhone simulé. Trois faiblesses :

- `expo-audio` 58 (`AudioStream.swift`) divise le temps d'horloge de l'appareil par un milliard comme
  s'il s'agissait de nanosecondes ; sur iPhone une unité vaut 125/3 ns. L'horodatage avance donc 41
  fois trop lentement : compteur et niveau figés, alerte de silence et limite de 2 minutes jamais
  atteintes.
- la capture se fait en mode « mesure », sans l'amplification automatique de la voix ; notre seuil de
  silence (−40 dB), réglé pour les navigateurs, pouvait écarter une vraie voix.
- micro refusé une fois : iOS ne repose plus la question, et une session fermée depuis un autre
  appareil donnait « Je n'ai pas compris ».

## Décision

- La durée se calcule sur le son reçu (`pcm16Seconds`), jamais sur l'horodatage du module.
- `captureToWav` garde une voix faible si elle se détache du bruit de fond (`isVoice`, plancher à
  −60 dB) et l'amplifie avant l'envoi (`speechGain`, 32 dB au plus). Un bruit régulier n'est pas
  envoyé : la transcription inventerait des mots.
- Micro refusé auparavant : une fenêtre propose d'ouvrir les réglages du téléphone.
- Refus de session : renouvelée, puis redemandée une seule fois (comme F-448).

## Conséquences

- Vaut pour Manon, la dictée du devis, celle du projet et, pour les réglages, les vocaux.
- Le niveau réel d'un iPhone n'a pas été mesuré : à écouter sur un vrai téléphone.
- Aucun changement de module natif ; livré avec le prochain build.
