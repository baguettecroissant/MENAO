# ADR 0668 : Le client qui appelle entre tout seul au carnet (F-509)

- Statut : accepté
- Date : 2027-01-01

## Contexte

Après un appel, la secrétaire notait déjà le nom, le numéro, la ville, l'adresse et le besoin sur la
fiche de l'appel (ADR 0472). Pour en faire un client, l'artisan devait toucher « Ajouter au carnet »
(ADR 0592). Sur un chantier, il ne le fait pas, et le client n'est nulle part quand il le cherche.

## Décision

**À la fin d'un vrai appel, la fiche du client est créée** (`app.secretary_add_client`, appelée par le
rapport de fin d'appel) : prénom, nom, téléphone, adresse, code postal, ville et une note avec la date
et la nature des travaux. L'appel lui est rattaché.

**Seulement un client.** L'analyse de l'appel dit maintenant si la personne est un client (`client`) :
un fournisseur, un confrère, un candidat ou une administration n'entre pas au carnet. En cas de doute,
non. Sans analyse, seul un rendez-vous pris pendant l'appel fait foi. Ni appel d'essai, ni démarchage,
ni numéro masqué, ni appel sans nom, ni l'artisan ou son équipe qui essaient la ligne.

**Jamais de doublon, jamais de fiche modifiée.** Numéro déjà au carnet : l'appel y est rattaché, la
fiche ne change pas. Même nom avec un autre numéro : l'artisan choisit. Client MENAO, même avant que sa
demande soit acceptée : rien n'est créé. Client rangé : il ne revient pas tout seul.

**Une société reste à compléter.** Une fiche professionnelle exige un SIREN, qui n'est pas dit au
téléphone : « Ajouter au carnet » ouvre alors la fiche professionnelle avec le nom de la société, et le
registre remplit le SIREN. La mettre comme particulier fausserait ses factures.

**L'artisan garde la main.** La fiche de l'appel dit « Ajouté à votre carnet », avec « Voir sa fiche »
et « Retirer » (fiche rangée, tant qu'aucun chantier n'est ouvert). Pas de réglage de plus.

## Conséquences

- Migration `20270302090000_client_au_carnet.sql` (`secretary_calls.created_client_id`,
  `secretary_remove_client`), à passer avant la fonction `voice-assistant` et le site.
- Un échec de création ne fait jamais perdre la fiche de l'appel.
- Les appels déjà reçus ne sont pas repris.
- L'appli a les mêmes gestes à sa prochaine version ; la création, elle, se fait en base, sans attendre.
- `TODO(legal)` : durée de conservation d'un contact né d'un appel et jamais devenu client.
