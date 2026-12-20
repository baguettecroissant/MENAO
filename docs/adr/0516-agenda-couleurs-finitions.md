# 0516 — Agenda : couleurs franches et finitions (lot 6 de la refonte, F-333)

Date : 20/12/2026 · Statut : accepté (maquette validée : « Maquette validée, go »)

## Contexte

Sur le terrain, beaucoup d'artisans lisent mal l'agenda : blocs pâles à texte coloré, chantiers
dans la couleur de leur étape (cinq teintes proches de la visite ou de Manon), occupé et perso
presque pareils. L'annulation d'une visite restait sur la fiche du chantier (ADR 0509), et rien
ne disait à l'artisan si le client serait bien là le lendemain.

## Décision

### 1. Couleurs franches (site et appli)

- **Blocs pleins, texte blanc, une couleur par type**, la même partout : `AGENDA_COLORS`
  (`@menao/ui-tokens`) — visite bleu `#1d4ed8`, chantier orange `#c2410c` (jours de travaux et
  démarrage, quelle que soit l'étape), Manon rose foncé `#be185d`, perso anthracite `#3f4a5a` ;
  occupé en hachures grises avec un filet, proposé en contour pointillé bleu sur fond blanc. Chaque
  fond garde un contraste d'au moins 4,5:1 avec le blanc.
- La couleur par étape (`STAGE_COLORS`, ancien `chantierTone`) quitte l'agenda ; elle reste dans
  Chantiers et l'accueil.
- **Une icône sur chaque bloc** (visite, casque, casque-micro, cadenas, téléphone, horloge) et une
  **légende en haut de l'agenda** (calques masqués en retrait). Site : `look.ts` porte des styles
  (fond, texte, contour) au lieu de classes, utilisés par la grille, les bandes de la semaine, le
  mois (étiquette pleine pour un jour de chantier, points sinon), la liste, le jour sur téléphone,
  la colonne de gauche, la fiche et le formulaire. Sélection et focus : anneau sombre décalé,
  visible sur toutes les couleurs.

### 2. Annuler la visite depuis l'agenda

- RPC `public.artisan_cancel_visit(p_appointment uuid, p_reason text)` (contrat partagé avec
  l'appli) : patron ou chef d'équipe (`my_manager_artisan_id`, `can_see_chantier`), visite
  planifiée et à venir, motif `empechement`, `meteo`, `client` ou `autre`
  (`VISIT_CANCEL_REASONS`, `packages/core`). La visite passe en `annule`, le client est prévenu
  (notification existante `rdv_annule`, e-mail et push, avec le motif au fil de la phrase), et
  l'événement `visite_annulee` est inscrit au journal par `transition_chantier()` sans changer
  l'état : sans visite prévue, un chantier en `rdv_planifie` est « Rendez-vous à fixer ».
  `visite_annulee` est accepté depuis tous les états actifs (77 transitions).
- L'ancienne `artisan_cancel_visit(p_chantier_id uuid)` (fiche du chantier, ADR 0466) reste, pour
  les applis déjà installées.
- Fiche du rendez-vous : « Annuler la visite », motif en un toucher, case « Proposer tout de
  suite d'autres créneaux » cochée par défaut (client MENAO seulement) qui ouvre ensuite l'outil
  de la messagerie (`SlotsPicker`, `propose_conversation_slots`, ADR 0514).

### 3. Confirmation du client dans le rappel de la veille

- Le rappel du client (`rdv_rappel`, e-mail et SMS) porte un lien `menao.fr/r/<code>` : code
  aléatoire de 16 caractères (96 bits) ; seule son empreinte SHA-256 est gardée
  (`appointment_confirmation_links`, RLS sans lecture directe), un lien par visite, valable
  jusqu'au début de la visite. Le SMS tient toujours en 160 caractères GSM (titre raccourci,
  lien entier).
- Page publique `/r/[code]`, hors coque, non indexée, sans connexion : prénom de l'artisan (ou
  entreprise), jour, heure, commune ; « Je confirme » ou « Je dois décaler ». Rien n'est répondu à
  l'ouverture (aperçus de lien). RPC `visit_confirmation(p_code)` et
  `answer_visit_confirmation(p_code, p_answer)`, idempotente.
- Colonnes `appointments.client_confirmation` (`null`, `confirme`, `a_decaler`) et
  `client_confirmed_at`, remises à null (avec le rappel et le lien) quand l'heure de la visite
  change. Agenda : pastille blanche avec coche « Confirmé », « En attente » une fois le rappel parti
  sans réponse, « À décaler » (`visitConfirmation`, `packages/core`).
- « Je dois décaler » prévient l'artisan (nouvelle notification `rdv_a_decaler`, transactionnelle,
  partagée avec le chef d'équipe) ; la page dit qu'il va proposer d'autres créneaux dans la
  messagerie. Le choix direct d'un créneau libre sur la page n'est pas fait : il demanderait de
  calculer les disponibilités de l'artisan sans session et de les exposer au porteur du lien.

### 4. Appli

- Mêmes couleurs (`AGENDA_COLORS`), icônes et légende ; mêmes pastilles de confirmation ;
  « Annuler la visite » par la même RPC et les mêmes motifs.
- Agenda consultable **hors connexion sur 14 jours** (dernière lecture gardée sur le téléphone,
  modifications désactivées tant que le réseau manque).

## Conséquences

- Météo reportée : la clé Météo-France n'est pas posée ; rien n'est affiché en attendant.
- Les visites d'un chantier « Mes clients » (client hors MENAO) n'ont ni lien de confirmation ni
  message au client à l'annulation ; la fiche le dit.
- Le rappel n'est toujours envoyé que pour les chantiers en `rdv_planifie` (règle F-18
  inchangée).
