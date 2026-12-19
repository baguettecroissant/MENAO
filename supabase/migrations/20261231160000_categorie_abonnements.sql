-- Facture électronique, lot F (lot 123, F-319, ADR 0507) : catégorie de dépense « Logiciel et
-- abonnements », où se range toute seule la facture d'abonnement de MENAO reçue par la
-- plateforme de l'artisan. Valeur ajoutée seule dans sa migration (elle ne peut servir que dans
-- une transaction suivante).
alter type public.expense_category add value if not exists 'abonnements';
