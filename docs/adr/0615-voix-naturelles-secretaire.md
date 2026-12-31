# ADR 0615 — Trois voix plus naturelles pour la secrétaire (F-453)

Date : 28/12/2026 · Statut : remplacé par l'ADR 0655 · Complète l'ADR 0469

## Contexte

Des quatre voix proposées à l'artisan, seule celle de Manon plaisait : les trois autres sonnaient
« assistant téléphonique ». Sept extraits ont été enregistrés avec la même phrase, le même volume et
le même circuit que les vrais appels (Vapi) ; trois ont été choisis à l'écoute.

## Décisions

1. **Marine, Max et Jules** remplacent Lucie, Marcel et Alexandre. Manon ne change pas.
2. **Les clés restent** (`lucie`, `marcel`, `alexandre`) : elles sont enregistrées en base, contrôlées
   par une liste fermée et connues de l'application déjà installée. Aucune migration ; un artisan
   qui avait choisi Lucie entend Marine, avec son prénom dans la première phrase.
3. **Un moteur par voix** (`SecretaryVoiceModel`) : Manon garde Flash v2.5, les trois autres parlent
   sur Eleven v4 Turbo, le moteur de leurs extraits. ElevenLabs annonce pour les deux un délai médian
   d'environ 100 ms ; le prix au caractère serait le même (relevé d'un site tiers, à confirmer sur les
   factures de Vapi).
4. **Extraits** : mêmes adresses, nouveau son. L'application installée fait donc entendre la vraie
   voix, même si elle affiche encore l'ancien prénom jusqu'à sa prochaine version.

## Conséquences

- `voice-session` et `voice-assistant` lisent le catalogue : à déployer en même temps que le site.
  Tant qu'une seule des deux parties est à jour, l'appel d'essai garde la voix de repli (Manon).
- Le délai réel de v4 Turbo pendant une conversation n'a pas été mesuré : à relever sur les premiers
  appels (`performanceMetrics` de Vapi), à comparer aux 340 à 430 ms de Flash v2.5.
- v4 Turbo ne se règle pas par balises SSML : ne pas en ajouter dans les textes de la secrétaire.
