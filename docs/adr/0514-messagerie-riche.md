# 0514 — Messagerie riche (F-331)

Date : 19/12/2026

## Contexte

Lot 4 de la refonte « agenda, messagerie, Mon compte » : la messagerie devient un outil de
travail pour l'artisan. La maquette « messagerie riche » (5 écrans) a été validée le 19/12/2026
avec les recommandations : vocal simple maintenant, texte sous les vocaux plus tard (fournisseur et
prix à choisir) ; vocaux de 2 minutes au plus, permis aux deux parties ; notes internes dans le
fil ; réponses toutes faites communes à l'entreprise, gérées par le patron.

## Décision

- **Nouveaux types de messages** (`message_kind`) : `vocal`, `creneaux`, `demande_photos`, et
  `note` (réservé au fil, jamais stocké dans `messages`). Contrainte `messages_check` réécrite
  type par type ; colonnes `duration_seconds` (1 à 120), `slots` (1 à 3), `chosen_slot`.
- **Vocal** : enregistré dans le navigateur (MediaRecorder, AAC d'abord, WebM sinon) ou sur le
  téléphone (expo-audio, m4a mono 64 kbit/s). Déposé dans `uploads` puis vérifié par
  `process-upload` (purpose `message_voice` : en-tête AAC ou WebM lu dans le fichier, 5 Mo au
  plus), rangé dans `message-attachments` et enregistré par `record_message_voice` (service_role
  seul ; 300 vocaux par chantier au plus). Lecture par URL signée. Pas de transcription.
- **Notes internes** : table `chantier_notes` à part, pour qu'aucune fonction existante (non-lus,
  charte, export, notifications, push) ne puisse les voir. RLS : l'entreprise qui voit le
  chantier et l'équipe MENAO, jamais le particulier. `chantier_messages` les ajoute au fil côté
  entreprise (type `note`). Temps réel sur la table.
- **Créneaux à choisir** : le patron ou le chef propose 1 à 3 créneaux (tirés de l'agenda par
  `suggestSlots`, ou ajoutés à la main), au moins 1 h à l'avance. Le client en choisit un :
  `choose_conversation_slot` déplace le rendez-vous planifié du chantier (ou le crée), et prévient
  le patron (`creneau_choisi`). Une proposition plus récente remplace l'ancienne (état calculé par
  `app.slot_proposal_state` : ouvert, choisi, remplacé, passé).
- **Demande de photos** : carte dans le fil ; le client répond d'un toucher (pièces jointes
  existantes).
- **Réponses toutes faites** : table `message_templates` (une ligne par entreprise, 20 réponses au
  plus), lues par toute l'entreprise, enregistrées par le patron seul. Sans réglage : 6 réponses
  de départ (`DEFAULT_MESSAGE_TEMPLATES`). `{prénom}` et `{date de visite}` se remplissent à
  l'envoi (`fillMessageTemplate`).
- **Feuille « + »** côté entreprise : rendez-vous, demande de photos, devis (lien vers le devis du
  chantier), photo ou fichier, adresse (texte mis dans le champ), note interne.
- **Recherche** dans les messages en haut de la liste (site et appli) : `search_my_messages`,
  sans accents ni majuscules (`app.fold_text`), messages non masqués et notes internes de
  l'entreprise. Recherche dans une seule conversation et filtre « Vocaux » reportés.
- **Push et e-mails** : libellés « Message vocal », « Propose des créneaux de visite »,
  « Demande des photos » (`messagePushContent`).

## Conséquences

- Les applis déjà installées affichent les nouveaux types comme un message sans texte, et les
  notes internes comme un message de l'entreprise (jamais côté client) jusqu'à la mise à jour.
- TODO(legal) : durée de conservation des vocaux et des notes internes à faire valider (même
  régime que les messages pour l'instant).
- Texte sous les vocaux : à décider plus tard (fournisseur, prix, consentement).
