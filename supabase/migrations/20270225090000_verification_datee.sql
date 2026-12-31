-- F-504 (ADR 0663) : la date et l'heure auxquelles l'artisan a coché « J'ai vérifié… » avant d'envoyer
-- un devis ou un avenant (contrat, article 12.3). Vide : envoi d'avant ce jour, ou d'une appli qui ne
-- transmet pas encore la case. Qui a envoyé : le journal du chantier (`chantier_events`).

alter table public.quotes add column verified_at timestamptz;
comment on column public.quotes.verified_at is
  'Case « J''ai vérifié ce devis » cochée par l''artisan à l''envoi (F-504). Vide : aucune preuve gardée.';
alter table public.quote_amendments add column verified_at timestamptz;
comment on column public.quote_amendments.verified_at is
  'Case « J''ai vérifié cet avenant » cochée par l''artisan à l''envoi (F-504). Vide : aucune preuve gardée.';

-- Fonctions en service reprises telles quelles, avec un paramètre de plus.
do $do$
declare
  v_patch record;
  v_def text;
begin
  for v_patch in
    select * from (values
      ('public.artisan_send_quote(uuid, integer, date, integer, boolean, integer, date)', true,
       'p_valid_until date DEFAULT NULL::date)', 'p_valid_until date DEFAULT NULL::date, p_verified boolean DEFAULT false)',
       'sent_at = now(),', 'sent_at = now(),
    verified_at = case when p_verified then now() end,'),
      ('public.artisan_send_amendment(uuid)', true,
       '(p_id uuid)', '(p_id uuid, p_verified boolean DEFAULT false)',
       'sent_at = now(),', 'sent_at = now(),
    verified_at = case when p_verified then now() end,'),
      -- L'assistante : la case de la carte (`accord`) est exigée par assistant_run_action.
      ('app.assistant_run_office(text, jsonb)', false,
       '(p_args ->> ''valable'')::date)', '(p_args ->> ''valable'')::date, p_args ? ''accord'')',
       'public.artisan_send_amendment(am.id)', 'public.artisan_send_amendment(am.id, p_args ? ''accord'')'),
      ('public.assistant_run_action(uuid, text)', false,
       '-- Envoi d''un devis (contrat', '-- Envoi d''un devis ou d''un avenant (contrat',
       'que vous avez vérifié ce devis, ou envoyez-le', 'que vous avez vérifié ce document, ou envoyez-le')
    ) as p (fn, signature, old_1, new_1, old_2, new_2)
  loop
    v_def := pg_catalog.pg_get_functiondef(v_patch.fn::regprocedure);
    if pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_patch.old_1, ''))
         <> pg_catalog.length(v_patch.old_1)
       or pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_patch.old_2, ''))
         <> pg_catalog.length(v_patch.old_2) then
      raise exception '% : repère introuvable ou répété', v_patch.fn;
    end if;
    v_def := pg_catalog.replace(pg_catalog.replace(v_def, v_patch.old_1, v_patch.new_1), v_patch.old_2, v_patch.new_2);
    if v_patch.signature then
      execute pg_catalog.format('drop function %s', v_patch.fn::regprocedure);
    end if;
    execute v_def;
  end loop;
end;
$do$;

revoke execute on function
  public.artisan_send_quote(uuid, integer, date, integer, boolean, integer, date, boolean),
  public.artisan_send_amendment(uuid, boolean)
  from public, anon;
grant execute on function
  public.artisan_send_quote(uuid, integer, date, integer, boolean, integer, date, boolean),
  public.artisan_send_amendment(uuid, boolean)
  to authenticated;
