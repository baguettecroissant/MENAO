# ADR 0433 — Brouillon de devis prêt dès l'acceptation

Date : 4 décembre 2026 · Fonctionnalité : F-235 · Complète les ADR 0234, 0294, 0307 et 0431

## Contexte

Le comparatif annonçait en Premium un « brouillon de devis prêt dès la demande » qui n'existait
pas (ADR 0431). Maquette du lot 94 validée le 4 décembre 2026 (« ok validé, code-le »), avec trois
choix : l'envoi reste bloqué tant qu'une ligne « À chiffrer » est à 0 € (sauf si l'artisan l'a
relue), les demandes directes ont aussi leur brouillon, et l'artisan peut couper le brouillon
automatique dans « Mes réglages de devis ».

## Décision

- **Quand** : dès que la demande passe en « acceptée » (visite fixée, ou créneaux proposés en
  attendant le choix du client ; demandes directes comprises). Le brouillon est rattaché à la
  demande (`quote_auto_drafts.request_id`), pas au chantier, qui n'existe qu'une fois la visite
  fixée. Formules Premium et Ultimate (`plans.limites.agents.brouillon_devis`), interrupteur
  `artisan_pricing_settings.auto_draft` (allumé par défaut).
- **File** : déclencheurs sur `requests` → `quote_auto_drafts` (`a_preparer`), appel immédiat de
  l'Edge Function `quote-draft` par pg_net (secret des notifications), filet `cron` toutes les
  2 minutes (traitement bloqué repris, trois essais), purge à 90 jours. « Réessayer » et
  « Préparer le brouillon » : `artisan_prepare_quote_draft` (cinq préparations par demande).
- **Le prix ne vient jamais du modèle** : le modèle lit la demande (sans nom, e-mail ni
  téléphone), ses photos (quatre au plus) et la liste des références de l'artisan sans aucun
  prix ; il pose les lignes, les parties, les quantités et la référence qui correspond.
  `resolveDraftLines` (`@menao/core`) pose le prix, dans cet ordre : bibliothèque de l'entreprise,
  dernier prix de ses devis sur 12 mois, bibliothèque MENAO chiffrée avec ses réglages (prix de
  l'heure, coefficient), sinon « À chiffrer » à 0 €. Les lignes « Ajouté à chaque brouillon »
  (`artisan_draft_lines`, dix au plus) sont ajoutées en fin de devis.
- **Origine de chaque ligne** (source, partie, quantité estimée et son calcul, mots de la demande,
  référence de prix, relue) : gardée en privé avec le coût (`quote_line_costs.origin`, coût
  désormais facultatif). Elle alimente les puces de l'éditeur et le panneau « D'où vient la
  ligne ». « Valider la ligne », ou toute modification de la ligne, la marque relue.
- **Envoi bloqué en base** (`quotes_lines_priced`) tant qu'une ligne « À chiffrer » est à 0 € et
  pas relue : même règle sur le site et dans l'application.
- **Rien ne part au client** : la notification `brouillon_devis_pret` va au patron (lignes,
  lignes à chiffrer, total HT) ; la carte « Votre devis est prêt à relire » s'affiche sur la
  demande acceptée (aperçu des lignes) et sur la fiche du chantier (éditeur). L'éditeur s'ouvre
  sur le brouillon tant qu'aucun devis n'est enregistré ; sinon il le propose à côté (« Ajouter
  au devis » ou « Écarter »). Enregistrer le devis reprend le brouillon ; « Devis vide » et
  « Tout effacer » l'écartent.
- **« Mes réglages de devis »** (`/pro/devis/reglages`) : interrupteur, ordre des prix, lignes
  ajoutées à chaque brouillon, réglages de chiffrage.
- **IA** : modèle des devis (`quoteModel()`), sortie JSON structurée ; le journal `ai_runs`
  (`quote-draft`) ne garde que des métriques (règle 11).

## Ce qui n'est pas fait

- La partie « Présentation du devis » de la maquette (TVA proposée, acompte, validité) : ces
  réglages n'existent pas encore comme réglages d'entreprise ; l'acompte reste réglé à l'envoi.
- L'éditeur garde sa présentation en cartes (refonte « Nette ») au lieu du tableau de la maquette ;
  il en reprend le contenu : parties, puces d'origine, quantité estimée, panneau, alerte d'envoi.
- Dans l'application, pas de lien vers les formules (règle 10) ni de panneau « D'où vient la
  ligne » : puces et règle d'envoi seulement.

## Conséquences

- Coût : un appel du modèle par demande acceptée en Premium et Ultimate (plus les
  « Réessayer », cinq au plus).
- Toute modification de la fonction impose `supabase functions deploy quote-draft`.
