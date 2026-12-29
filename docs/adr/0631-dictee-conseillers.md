# ADR 0631 — La dictée dans les outils des conseillers

- Statut : accepté
- Date : 29 décembre 2026
- F-468. Complète les ADR 0223, 0224 et 0627.

## Contexte
- Le compte rendu et le coach d'objections se dictent déjà ; l'entraînement, les notes et les messages demandaient encore un clavier.

## Décision
- Un micro dans l'entraînement : la réponse part dès qu'elle est dite, comme devant l'artisan. Si l'envoi échoue, le texte revient dans le champ.
- Un micro dans les notes de suivi, le message de relance, les messages du copilote et le résumé de visite (`DictationArea`). Le texte s'ajoute à la suite et reste à relire : rien ne s'enregistre ni ne s'envoie seul.
- Même transcription que le reste de MENAO (`transcribe`, Voxtral de Mistral AI) : ni l'audio ni le texte n'y sont conservés.
- Conseiller actif : 150 dictées par heure, et 900 par réseau. Une formation réunit plusieurs conseillers sur la même connexion, et 60 par réseau n'y suffisaient pas.

## Conséquences
- La démo de l'espace commercial montre le micro sans l'activer.
