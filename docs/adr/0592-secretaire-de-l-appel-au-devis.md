# ADR 0592 : De l'appel au devis, et des réglages qui se règlent tout seuls (F-424)

- Statut : accepté
- Date : 2026-12-27

## Contexte

La page Secrétaire montrait les appels mais s'arrêtait là : l'artisan recopiait le nom et le numéro
dans son carnet, puis dans un devis, puis dans l'agenda. « Créer la demande » envoyait au client un
lien vers MENAO, alors que ce client appelle déjà l'artisan. La mise en route demandait de deviner
quoi faire en premier, et l'état affiché disait « en service » sur une ligne jamais branchée. Sur
iPhone, le bouton d'activation ne marchait pas : iOS ignore un lien d'appel contenant `*` ou `#`.

## Décision

**L'appel devient quelque chose.** Depuis sa fiche : « Créer le devis » (client, chantier et titre
repris de l'appel), « Poser un rendez-vous » (créneaux libres de l'agenda, puis SMS de confirmation
écrit d'avance, envoyé par le téléphone de l'artisan) et « Ajouter au carnet ». L'appel est rattaché
au client et au chantier (`secretary_attach_call`) et passe en « Traité ».

**Le numéro est reconnu** (`my_secretary_callers`) : nom du carnet et chantier en cours s'affichent à
la place d'un numéro. Un client MENAO n'est reconnu qu'une fois sa demande acceptée : avant, son
identité n'est pas montrée. La fiche du carnet reste au patron.

**Trois étapes pour commencer** : horaires de rendez-vous (les horaires courants en un toucher),
branchement de la ligne, vérification. La carte disparaît une fois la secrétaire en service. L'état
en haut de page dit la vérité : pas branchée, en attente de vérification, en service ou en pause.

**Le bon geste pour chaque téléphone.** Android ouvre le clavier avec le code ; l'iPhone copie le
code, avec la marche à suivre ; l'ordinateur montre un QR code qui ouvre la même page sur le portable
(page connectée : aucun numéro dans une page publique). En changeant de réglage ou de ligne, l'ancien
renvoi est annulé d'abord : les deux renvois ne se remplacent pas l'un l'autre.

**Plus de bouton « Enregistrer » dans les réglages** : chaque changement part tout de suite, dans
l'ordre, et la page dit « Enregistré ». Une saisie refusée reste à l'écran avec sa raison.

**« En ce moment »** : une consigne passagère avec sa date de fin (`notice`, `notice_until`), ajoutée
aux consignes de l'appel puis oubliée toute seule. Les consignes courantes se cochent, selon le
métier.

**Numéro dédié** : la vérification aboutit même quand l'opérateur ne transmet pas la ligne d'origine.

## Conséquences

- Migration `20270124100000_secretaire_vers_devis.sql`. Tant que la production ne l'a pas, les écrans
  se passent des nouveautés (lectures à part) et l'enregistrement utilise l'ancienne fonction.
- « Créer la demande » disparaît du site ; l'appli le garde jusqu'à une prochaine version.
- Sans numéro MENAO ouvert pour l'artisan, la deuxième étape propose l'appel d'essai et un conseiller,
  au lieu d'un code qui n'existe pas.
