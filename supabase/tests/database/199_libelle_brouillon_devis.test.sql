-- Libellé du comparatif pour le brouillon de devis (F-235, ADR 0433) : « dès que vous acceptez »,
-- réservé à Premium et Ultimate.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

select is_empty(
  $$ select 1 from public.plan_features where libelle = 'Brouillon de devis prêt dès la demande' $$,
  'ancien libellé retiré');
select results_eq(
  $$ select categorie, valeurs from public.plan_features
     where libelle = 'Brouillon de devis prêt dès que vous acceptez' $$,
  $$ values ('Devis et plans'::text, '{"base": false, "premium": true, "entreprise": true}'::jsonb) $$,
  'nouveau libellé, même rubrique, Premium et Ultimate');

select * from finish();
rollback;
