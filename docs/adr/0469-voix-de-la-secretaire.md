# ADR 0469 — Voix de la secrétaire (F-273)

Date : 10/12/2026 · Statut : accepté

## Contexte

La secrétaire de l'artisan (ADR 0232) parlait avec une seule voix, réglée dans l'assistante Vapi
« Secrétaire artisan ». Maquette validée le 10/12/2026 (site et application, « garde les deux
ajouts ») : l'artisan choisit la voix qui répond à ses clients.

## Décisions

1. **Quatre voix** ElevenLabs (Flash v2.5) : Claire, posée (par défaut), Lucie, souriante,
   Marcel, chaleureux, Alexandre, calme. Catalogue `SECRETARY_VOICES` dans `@menao/core`
   (`secretary-voice.ts`) : clé stable, prénom, qualificatif, genre, identifiant ElevenLabs,
   modèle et extrait audio. Les identifiants ElevenLabs ne figurent que là.
2. **Base** : colonne `secretary_settings.voice` (liste fermée, `claire` par défaut) ;
   `save_secretary_settings` reçoit `p_voice` en option (sans elle, la voix déjà choisie est
   gardée) ; `voice_secretary_context` renvoie `voix`.
3. **Un seul modèle d'assistante reste dans Vapi.** `voice-session` renvoie la surcharge `voice`
   et ajoute aux variables de l'appel les accords `{{assistant_e}}` (« l'assistante » ou
   « l'assistant »), `{{elle_il}}` et `{{genre}}`, utilisés par le premier message et la consigne.
   Le navigateur ne passe la voix en surcharge (`assistantOverrides.voice`) que pour la
   secrétaire, jamais pour le devis ni pour Manon. La construction (`secretaryAssistantOverrides`)
   est dans le cœur : le futur webhook « assistant-request » des vrais numéros renverra la même.
4. **Écrans** (site `/pro/secretaire`, réglages et carte ; application `/pro-secretaire`) : le bloc
   « Voix » suit « Nom annoncé au téléphone », avec un bouton « Écouter » par voix et les premiers
   mots au téléphone. Les phrases de la page s'accordent au genre de la voix (« Elle »/« Il »,
   « Appelez-la »/« Appelez-le ») ; la carte « Ce que votre secrétaire sait faire » gagne une
   ligne « Voix ». Exemples (ADR 0364) : la voix par défaut.
5. **Extraits** : `apps/web/public/audio/secretaire/<clé>.m4a` (AAC, une dizaine de secondes),
   lus par un élément audio sur le site et par expo-audio dans l'application, depuis l'adresse
   publique du site. Un avatar rond par voix (`apps/web/public/assistant/secretaire/<clé>.webp`,
   texte alternatif : le prénom) dans les cartes de voix, l'encadré des premiers mots et la ligne
   « Voix » de la carte (site). Remplacé par un combiné photographié par voix, sur le site
   (F-354) puis dans l'application (F-376, ADR 0546).

## Conséquences

- La voix réglée dans l'assistante Vapi ne sert plus que de repli.
- La consigne Vapi (hors dépôt, `medias/secretaire-vocale/consigne-secretaire-artisan.md`) utilise
  `{{assistant_e}}` et `{{genre}}` ; elle est publiée dans Vapi à la main.
- Tests : `secretary-voice.test.ts` (cœur), pgTAP `122_secretaire_dediee` (voix par défaut, voix
  refusée hors liste, voix gardée sans `p_voice`, contexte de l'appel).
