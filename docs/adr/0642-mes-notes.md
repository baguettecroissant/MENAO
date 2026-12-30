# ADR 0642 — « Mes notes », le carnet de l'artisan (F-481)

- Statut : accepté (30/12/2026)
- Fonctionnalité : F-481

## Contexte

Un artisan note partout : cotes, codes d'entrée, idées, choses à racheter. L'espace n'avait que les
notes d'une visite, celles de l'équipe et celles d'une fiche client, chacune à sa place. Il manquait un
carnet à lui.

## Décision

- **Un carnet par personne.** Une note est un texte, des photos (10 au plus) ou les deux. Son auteur seul
  la lit : ni le client, ni l'équipe, ni le patron, ni MENAO. Elle part avec lui s'il quitte l'entreprise.
- **Rangée ou non.** Une note se range, s'il le veut, avec un chantier ou un client du carnet ; elle se
  retrouve alors sur leur fiche. Un chantier supprimé ne supprime pas la note.
- **Rien à enregistrer.** Fermer une note la garde, sur le site comme dans l'appli.
- **Dictée, photo, recherche, « garder en tête »** : les composants existants. Pas de dossier,
  d'étiquette ni de rappel : une date à ne pas manquer reste un rappel de l'assistante.
- **L'assistante** lit le carnet quand l'artisan lui parle et y écrit (`note_carnet`, geste direct qui se
  défait). « Note que… » va dans le carnet ; « note pour l'équipe » reste une note d'équipe.
- **Les notes de visite et d'équipe ne changent pas** ; la ligne « Mes notes » d'un chantier montre les
  deux carnets, celui de la visite et le sien.

## Technique

- Tables `artisan_notes` et `artisan_note_photos`, RLS par auteur, écriture par fonctions seulement
  (`save_my_note`, `pin_my_note`, `delete_my_note`…). Bucket privé `note-photos`, liens signés.
- Photos par `process-upload` (but `note_photo`), comme les autres.
- Mise en service : migration `20270209090000`, puis `process-upload` et `artisan-agent`, puis le site.
