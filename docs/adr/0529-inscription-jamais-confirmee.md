# 0529 — Une adresse mal tapée ne bloque plus l'inscription (F-345)

Date : 23/12/2026

## Contexte

À l'inscription, le compte est créé dès l'envoi du code, avant que l'adresse ne soit confirmée. Un
artisan qui se trompe d'adresse n'est jamais prévenu par e-mail ; il revient en arrière, corrige, et
lit « Cette entreprise a déjà un compte MENAO » (ADR 0175) : le premier compte, que personne ne
confirmera, garde le SIRET pour toujours. Sans aide, il ne pouvait plus s'inscrire.

Deux gênes allaient avec :

- en revenant du code, l'étape « compte » était vide : nom, téléphone, mot de passe et cases à
  refaire ;
- avec la même adresse, Supabase garde la première saisie et ignore la seconde sans le dire : un mot
  de passe ou une entreprise corrigés étaient perdus.

## Décision

- **Seul un compte dont l'adresse est confirmée tient une entreprise** (`app.siret_in_use`). Un
  compte jamais confirmé (`app.never_confirmed_account` : jamais connecté, jamais invité, dossier en
  brouillon) ne compte plus, ni à l'inscription, ni pour Google ou Apple, ni pour une inscription
  préparée par un conseiller (ADR 0395).
- **Il s'efface quand son SIRET est repris** (déclencheur sur `artisans.siret`), quelle que soit la
  porte d'entrée, y compris « Votre entreprise » dans un dossier. Il ne contient que ce qui a été
  tapé à l'inscription, parfois sous l'adresse de quelqu'un d'autre.
- **Même adresse : la dernière saisie compte.** `public.restart_signup` efface l'inscription jamais
  confirmée juste avant d'en créer une nouvelle. Elle ne répond rien, et pas plus d'une fois par
  minute et par adresse, comme l'envoi du code.
- **Rien à retaper** (site et application) : ce qui a été saisi à l'étape « compte » reste en
  mémoire le temps du parcours, jamais dans le navigateur ni sur le téléphone. « Modifier
  l'adresse » mène droit au champ (site). Renvoyer exactement la même saisie dans les dix minutes
  ramène au code déjà parti (`sentSignupFor`).

## Sécurité

`restart_signup` est appelable sans compte. Sans précaution, quelqu'un pourrait remplacer
l'inscription en cours d'un artisan par la sienne, avec son propre mot de passe, et attendre que
l'artisan la confirme. Deux protections :

- tant que le code est valable (une heure), il faut **connaître le mot de passe déjà tapé** ; dix
  essais par heure au plus ;
- une fois le code validé, **le mot de passe tapé dans ce parcours devient celui du compte**. Cela
  ferme aussi un cas qui existait déjà : une inscription commencée par un tiers avec l'adresse d'un
  artisan gardait le mot de passe du tiers après confirmation.

Le mot de passe n'est ni enregistré ni écrit dans les journaux.

## Limites

- Page rechargée dans l'heure, même adresse, autre mot de passe : la première inscription est gardée
  (entreprise et métiers compris, modifiables dans le dossier) ; le nouveau mot de passe s'applique.
- Confirmation par le lien de l'e-mail plutôt que par le code : le mot de passe du compte ne change
  pas.
- Deux associés qui s'inscrivent en même temps avec la même entreprise : le second prend la place du
  premier tant que celui-ci n'a pas confirmé son adresse ; son code ne vaut alors plus rien.
- Une adresse mal tapée qui existe et que son propriétaire confirme : l'entreprise est alors tenue,
  comme avant ; l'équipe la libère.

## Écarté

- **Attendre le code pour enregistrer l'entreprise** : le parcours, les relances et le rattachement
  à un conseiller partent de la fiche créée avec le compte.
- **Retirer seulement le SIRET de l'ancien compte** : il resterait un faux abandon de plus dans les
  listes de l'équipe, avec les coordonnées de l'artisan sous une adresse qui n'est pas la sienne.
