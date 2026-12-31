# 0646 — Parler à Manon et raconter une visite

- Date : 2026-12-30
- Statut : acceptée ; la voix de l'appareil est remplacée (ADR 0655)
- Fonctionnalité : F-485 (suite de F-427, F-472 et F-483)

## Contexte

L'artisan a les mains prises : au volant, sur l'échelle, en sortant de chez un client. L'assistante se
dictait une demande à la fois et répondait par écrit. La direction veut une vraie conversation, la plus
simple possible, sans compte ni abonnement de plus.

## Décision

- **Se parler.** Un bouton « onde » ouvre la conversation : elle écoute, part seule quand la phrase est
  finie, répond à voix haute, puis réécoute. Son portrait se touche pour lui couper la parole, envoyer
  tout de suite ou reprendre. « Écrire » revient au clavier, sur la même discussion.
- **La voix est celle du téléphone** (synthèse du navigateur, `expo-speech` dans l'application) :
  gratuite, sans prestataire, sans envoi du texte à l'extérieur. La plus belle voix française installée
  est choisie, au genre de l'assistante. Une voix payante se brancherait dans `TalkDevice.speak`.
- **Raconter une visite.** Un récit de cinq minutes au plus, avec ce qu'il ne faut pas oublier qui se
  coche au fil des mots. Il se relit et se corrige, puis l'assistante prépare le devis, les notes et le
  message au client. Rien ne part sans la relecture habituelle.
- **Un seul déroulé pour le site et l'application**, sans interface ni réseau, dans `packages/core` :
  `createTalk` et `createVisit`. Chaque plateforme n'apporte que son micro et sa voix.
- **Réponses faites pour l'oreille** (`voix: true`) : courtes, le détail reste à l'écran, réflexion plus
  brève sauf pour un devis, une facture ou un avenant.

## Garde-fous

- Un « oui » dit à voix haute n'accepte que les gestes de la dernière réponse que l'écrit accepte déjà.
  Un SMS se confirme sur sa carte, un devis se relit et s'envoie à l'écran (ADR 0552, 0620).
- Le micro se rend à chaque phrase ; sans voix pendant quinze secondes, la conversation se met en
  pause. Écran quitté : micro fermé, récit commencé gardé.
- L'accord avant tout envoi à l'IA (ADR 0630) vaut pour la voix. Aucun enregistrement n'est gardé.
- Plafonds de transcription d'un artisan relevés (240 phrases par heure) : une conversation en compte
  une par phrase. Plafond d'échanges avec l'assistante : 120 par heure et par personne.

## Conséquences

- `expo-speech` s'ajoute à l'application (module officiel d'Expo, version du SDK 58) : la conversation
  arrive avec la prochaine version publiée sur les stores.
- Aucune migration.
