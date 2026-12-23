# 0524 — Seize vidéos d'aide, et la recherche par nom dans le dossier (F-341)

Date : 23/12/2026

## Contexte

Les onze vidéos d'aide de l'inscription (ADR 0349) faisaient artificiel et montraient d'anciens
écrans. Il en manquait pour la formule, le contrat, l'IBAN, le Kbis et « Besoin d'aide ? ». En
production, le compartiment `aide-videos` était vide : la carte s'affichait sans image et la vidéo ne
démarrait pas.

Sur la page « Votre entreprise » du dossier, l'artisan ne pouvait changer d'entreprise qu'en tapant
14 chiffres, puis en lançant lui-même la vérification. À l'inscription, il tape simplement son nom.

## Décision

- **Seize vidéos refaites** (22 à 29 secondes, 1080 × 1920, 4 à 7 Mo), avec les écrans de décembre
  2026. Même place qu'avant : fichiers dans `medias/films/aide-v2` (hors Git), déposés par
  `scripts/aide-videos.mjs`, lus depuis le stockage Supabase (règle 13).
- **Une vidéo par écran, là où l'artisan en a besoin** : présentation et aide sur « Mon
  inscription », puis entreprise, métiers et zone, charte, fiche, formule, contrat, IBAN et Stripe ;
  chaque pièce, Kbis compris, a la sienne dans « Où trouver ce document ? ». Une fois l'abonnement
  pris, les vidéos sur la formule disparaissent.
- **Jamais la formule dans l'application** (règle 10) : `isAppHelpVideo` écarte les vidéos 12, 13 et
  14, mais aussi 01 et 15, où la ligne « Votre formule et votre paiement » passe à l'écran.
- **Changer d'entreprise = la recherche de l'inscription** (`CompanyFinder`, avec le secours de
  l'INSEE, ADR 0523), tant que le dossier est en brouillon. Toucher une entreprise l'enregistre et la
  vérifie dans le même geste (`chooseCompany`) ; le SIRET à la main reste possible. Le verrou après
  l'envoi ne change pas : il est en base.
- **Démonstration** (ADR 0522) : l'étape s'ouvre sur la recherche, et toucher un résultat remplit
  l'exemple. Rien n'est enregistré.

## Limites

- Un fichier déposé garde son nom, et les navigateurs le conservent 24 heures : après un nouveau
  dépôt, augmenter `HELP_VIDEOS_VERSION` (packages/core) pour que tout le monde voie la nouvelle
  vidéo.
- L'application garde la saisie du SIRET sur sa page « Mon entreprise » : la recherche par nom y
  existe déjà à l'inscription.
