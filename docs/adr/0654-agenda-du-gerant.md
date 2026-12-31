# 0654 — Agenda de l'entreprise et rendez-vous du patron (F-493)

Date : 31/12/2026 · Statut : proposée · Complète les ADR 0240, 0241, 0403 et 0612

## Contexte

Demande de Mickaël (30/12) : deux plannings, celui de l'entreprise et celui du gérant avec ses
propres rendez-vous. L'agenda du site savait déjà filtrer par personne (« Agenda de qui ? »), sans
retenir le choix ; l'appli ne filtrait pas. Surtout, la base laissait toute l'équipe, ouvriers
compris, lire les créneaux personnels du patron, avec leur motif et leur lieu.

## Décision

- **Un seul agenda, deux regards** : « Toute l'entreprise », « Mes rendez-vous », puis chaque
  personne. Même choix sur le site et dans l'appli, gardé sur l'appareil, par compte. Règles dans
  `packages/core/src/agenda-people.ts`. Les conflits et les moments libres se comptent toujours sur
  toute l'entreprise.
- **« Seulement pour moi : l'équipe ne le voit pas »** : colonne `artisan_blocked_slots.prive`, case
  proposée au patron qui a une équipe, cochée d'avance. Sans précision (ancienne appli, assistante),
  un créneau ajouté par ce patron reste à lui. Sans équipe, rien ne change.
- **Droits en base** : un créneau privé n'est lu, modifié ou supprimé que par le patron. Un ouvrier
  ne lit plus aucun créneau personnel. Un chef d'équipe ne peut pas en créer de privé.
- **L'heure reste prise** pour les créneaux proposés aux clients et pour la secrétaire. Les textes
  préparés par l'assistante et le lien d'agenda (.ics), que les chefs d'équipe peuvent lire, donnent
  l'heure sans le motif ni le lieu.

## Limites

- Un chef d'équipe n'est pas averti que le patron est pris à cette heure-là.
- Les créneaux déjà inscrits restent visibles des chefs d'équipe tant que le patron ne coche pas la
  case.
- Avec une équipe, le patron abonné au lien d'agenda y voit ses créneaux privés sans leur motif.
- Un créneau libéré par l'assistante juste avant la migration ne peut plus être remis par
  « Annuler » (la colonne manque dans l'ancienne copie).

## Mise en service

Migration `20270220090000_agenda_du_gerant` avant le site et avant tout nouveau build de l'appli, qui
lisent la colonne. L'appli déjà publiée continue de marcher.
