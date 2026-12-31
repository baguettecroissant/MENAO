# 0653. Les plans de l'architecte en option avec Premium

Date : 2026-12-31 · Statut : proposée · Fonctionnalité : F-492

## Contexte

La lecture des plans, les appels d'offres et les questions sur un plan sont compris dans Ultimate seulement. La carte Premium annonçait déjà « En option : déposez les plans de l'architecte · à venir ». Demande de Mickaël (30/12/2026) : ouvrir l'option, avec 5 plans par mois.

## Décision

- **Le même outil qu'en Ultimate**, 5 plans par mois au lieu de 10. Les questions sur un plan gardent leur limite commune (40 par mois).
- **La direction l'active** sur la fiche de l'artisan (Activité, « Abonnement »), entreprise par entreprise ; la base refuse tout autre rôle et l'écrit au journal (`artisan.option`).
- **Un seul endroit donne le droit** : `app.artisan_agents()`. Le site, l'application, l'assistante et les Edge Functions suivent sans changement. Les nombres se lisent dans `plans.limites` : `agents.plans_mois` (Ultimate) et `agents.plans_option_mois` (Premium). Le réglage `plan_lectures_mois` disparaît.
- **L'option suit la formule** : sans effet en Base, sans cumul en Ultimate. Coupée, les dossiers restent enregistrés mais ne s'ouvrent plus, comme après un passage à une formule plus petite.
- Au comparatif, une option ne compte pas dans « tout Base, plus N fonctions ».

## À décider : le prix

**TODO : Tim fixe le prix de l'option et la façon de la payer.** Aucun prix n'est écrit, aucun produit Stripe n'est créé et rien ne s'achète en ligne : l'artisan écrit à l'équipe, qui active. L'application n'a ni prix ni bouton d'achat (règle 10).

## Conséquences

- Table `artisan_options` (une ligne : option active), lue par l'équipe qui voit les artisans.
- Migration `20270219090000_option_plans_premium`, à passer avant le site ; `artisan-assistant` à redéployer (son guide cite l'option).
- Le comparatif et la carte Premium changent dès que la migration passe.
