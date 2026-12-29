# ADR 0608 : page profil des commerciaux, ouverte par leur carte de visite (F-445)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Le QR code imprimé sur la carte de chaque commercial mène à `/p/<code>/pro`. C'était une simple redirection vers la page d'atterrissage des campagnes (ADR 0266) : l'inscription était bien rattachée au commercial (ADR 0205), mais celui qui scannait ne retrouvait ni son nom, ni son numéro.

## Décision

- `/p/<code>/pro` devient une page : nom du commercial, « Enregistrer le contact », appeler, message, e-mail, puis « Créer mon compte artisan » et « Découvrir MENAO », les deux avec son code. L'adresse imprimée ne change pas.
- Un code de partenaire (ADR 0136) ou de parrain n'est pas concerné : la page redirige comme avant vers `/pro/rejoindre?p=<code>`. De même pour un commercial suspendu, et si la base ne répond pas : un QR code imprimé ne mène jamais à une erreur.
- La page est lue à chaque visite, comme le lien de confirmation d'un rendez-vous (ADR 0516), et non gardée en cache (règle 13) : elle contient des coordonnées qui doivent disparaître dès la suspension, et la même adresse peut répondre par une page ou par une redirection. Le trafic est celui de cartes remises en main propre.
- `/p/<code>/contact.vcf` donne le contact (vCard 3.0). Sur iPhone, il s'ouvre de lui-même à la première visite ; ailleurs, il faut toucher le bouton, car le fichier serait téléchargé sans prévenir. Le lien gardé dans le contact est celui du QR code.
- `commercial_card(code)` est lue sans compte et ne rend que ce qui est imprimé sur la carte. Le téléphone est celui du profil du commercial : un admin le saisit dans sa fiche (`admin_set_commercial_phone`, journalisé sans le numéro).
- Page jamais indexée, sans mesure d'audience : l'adresse contient le code d'une personne. Le suivi se fait par les inscriptions rattachées.

## Conséquences

- Un commercial qui change son téléphone dans l'application change aussi sa page ; la carte imprimée, elle, ne suit pas.
- Le code reste définitif : le changer casserait les cartes déjà imprimées.

## Complément du 2026-12-29 (F-462)

« Ma carte de visite », dans l'espace commercial, montre la carte remise à l'imprimeur au lieu de la carte « Nice » (ADR 0549) : même fond, mêmes textes, mêmes cotes, et un QR code vers la même adresse. Le dépôt ne contient que le fond, sans nom : les coordonnées sont celles du compte.
