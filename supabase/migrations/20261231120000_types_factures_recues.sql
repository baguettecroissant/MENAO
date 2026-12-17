-- Lot 119, lot C « réception » (F-312, ADR 0503) : valeurs d'énumération, à part car une nouvelle
-- valeur ne s'utilise pas dans la migration qui la crée.
-- Pièce « À vérifier » arrivée par la plateforme agréée.
alter type public.expense_piece_source add value if not exists 'facture_electronique';
-- Avoir d'un fournisseur : dépense négative.
alter type public.expense_kind add value if not exists 'avoir';
-- « n factures fournisseurs reçues », au patron seul (application et push).
alter type public.notification_type add value if not exists 'factures_electroniques_recues';
